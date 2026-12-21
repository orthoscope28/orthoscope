"""Slice encoders and masked aggregation modules shared by all models."""
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F


class SliceCNNEncoder(nn.Module):
    """Small 2D CNN that maps one MRI slice to a feature vector."""

    def __init__(self, width: int = 24, embed_dim: int = 64, dropout: float = 0.15):
        super().__init__()
        w = int(width)
        self.features = nn.Sequential(
            nn.Conv2d(1, w, kernel_size=3, padding=1),
            nn.BatchNorm2d(w),
            nn.ReLU(inplace=False),
            nn.MaxPool2d(2),
            nn.Conv2d(w, 2 * w, kernel_size=3, padding=1),
            nn.BatchNorm2d(2 * w),
            nn.ReLU(inplace=False),
            nn.Conv2d(2 * w, 4 * w, kernel_size=3, padding=1),
            nn.BatchNorm2d(4 * w),
            nn.ReLU(inplace=False),
            nn.MaxPool2d(2),
            nn.Conv2d(4 * w, 4 * w, kernel_size=3, padding=1),
            nn.BatchNorm2d(4 * w),
            nn.ReLU(inplace=False),
        )
        self.target_layer = self.features[13]  # last ReLU; used for Grad-CAM
        self.pool = nn.AdaptiveAvgPool2d(2)
        self.project = nn.Sequential(
            nn.Flatten(),
            nn.Linear(16 * w, embed_dim),
            nn.ReLU(inplace=False),
            nn.Dropout(dropout),
        )
        self.out_dim = embed_dim

    def forward_features(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        feat = self.features(x)
        emb = self.project(self.pool(feat))
        return feat, emb

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        _, emb = self.forward_features(x)
        return emb


class ResBlock(nn.Module):
    def __init__(self, c_in: int, c_out: int, stride: int = 1):
        super().__init__()
        self.conv1 = nn.Conv2d(c_in, c_out, kernel_size=3, stride=stride, padding=1, bias=False)
        self.bn1 = nn.BatchNorm2d(c_out)
        self.conv2 = nn.Conv2d(c_out, c_out, kernel_size=3, stride=1, padding=1, bias=False)
        self.bn2 = nn.BatchNorm2d(c_out)
        if stride != 1 or c_in != c_out:
            self.shortcut = nn.Sequential(
                nn.Conv2d(c_in, c_out, kernel_size=1, stride=stride, bias=False),
                nn.BatchNorm2d(c_out),
            )
        else:
            self.shortcut = nn.Identity()
        self.relu = nn.ReLU(inplace=False)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out = self.relu(self.bn1(self.conv1(x)))
        out = self.bn2(self.conv2(out))
        out = out + self.shortcut(x)
        return self.relu(out)


class SliceResEncoder(nn.Module):
    """Residual 2D CNN that maps one MRI slice to a feature vector."""

    def __init__(self, width: int = 24, embed_dim: int = 64, dropout: float = 0.15):
        super().__init__()
        w = int(width)
        self.stem = nn.Sequential(
            nn.Conv2d(1, w, kernel_size=3, stride=2, padding=1, bias=False),
            nn.BatchNorm2d(w),
            nn.ReLU(inplace=False),
        )
        self.layer1 = ResBlock(w, 2 * w, stride=1)
        self.layer2 = ResBlock(2 * w, 4 * w, stride=2)
        self.layer3 = ResBlock(4 * w, 4 * w, stride=1)
        self.target_layer = self.layer3  # used for Grad-CAM
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.project = nn.Sequential(
            nn.Flatten(),
            nn.Linear(4 * w, embed_dim),
            nn.ReLU(inplace=False),
            nn.Dropout(dropout),
        )
        self.out_dim = embed_dim

    def forward_features(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        x = self.stem(x)
        x = self.layer1(x)
        x = self.layer2(x)
        feat = self.layer3(x)
        emb = self.project(self.pool(feat))
        return feat, emb

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        _, emb = self.forward_features(x)
        return emb


# ---------------------------------------------------------------------------
# Masked pooling over a set (slices or planes)
# ---------------------------------------------------------------------------

def masked_mean(x: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
    """Mean over dim=-2 for x (..., K, D) with boolean mask (..., K)."""
    m = mask.unsqueeze(-1).to(x.dtype)
    return (x * m).sum(dim=-2) / m.sum(dim=-2).clamp(min=1.0)


def masked_max(x: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
    m = mask.unsqueeze(-1)
    filled = x.masked_fill(~m, -1e9)
    out = filled.max(dim=-2).values
    return out * m.any(dim=-2).to(x.dtype)


def masked_logsumexp(x: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
    m = mask.unsqueeze(-1)
    filled = x.masked_fill(~m, -1e9)
    lse = torch.logsumexp(filled, dim=-2) - torch.log(m.sum(dim=-2).clamp(min=1.0).to(x.dtype))
    return lse * m.any(dim=-2).to(x.dtype)


class GatedAttentionPool(nn.Module):
    """Gated attention pooling (Ilse, Tomczak & Welling, ICML 2018).

    a_k = softmax_k( w^T ( tanh(V h_k) * sigmoid(U h_k) ) )
    z   = sum_k a_k h_k
    Masked entries receive zero attention weight.
    """

    def __init__(self, dim: int, attn_dim: int = 32):
        super().__init__()
        self.V = nn.Linear(dim, attn_dim)
        self.U = nn.Linear(dim, attn_dim)
        self.w = nn.Linear(attn_dim, 1)
        self.attn_dim = attn_dim

    def forward(self, x: torch.Tensor, mask: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        logits = self.w(torch.tanh(self.V(x)) * torch.sigmoid(self.U(x))).squeeze(-1)
        logits = logits.masked_fill(~mask, -1e9)
        weights = torch.softmax(logits, dim=-1) * mask.to(x.dtype)
        pooled = torch.einsum("...k,...kd->...d", weights, x)
        return pooled, weights


class Aggregator(nn.Module):
    """Unified masked set aggregator returning (pooled, weights-or-None)."""

    def __init__(self, name: str, dim: int, attn_dim: int = 32):
        super().__init__()
        self.name = name
        self.attn = GatedAttentionPool(dim, attn_dim) if name == "attention" else None

    def forward(self, x: torch.Tensor, mask: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor | None]:
        if self.name == "mean":
            return masked_mean(x, mask), None
        if self.name == "max":
            return masked_max(x, mask), None
        if self.name == "logsumexp":
            return masked_logsumexp(x, mask), None
        if self.name == "attention":
            return self.attn(x, mask)
        raise ValueError(f"unknown aggregation '{self.name}'")


def build_aggregator(name: str, dim: int, attn_dim: int = 32) -> Aggregator:
    return Aggregator(name, dim, attn_dim)


__all__ = [
    "SliceCNNEncoder",
    "SliceResEncoder",
    "ResBlock",
    "GatedAttentionPool",
    "Aggregator",
    "build_aggregator",
    "masked_mean",
    "masked_max",
    "masked_logsumexp",
    "F",
]
