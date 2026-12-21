"""Model C — experimental residual CNN with attention-based slice aggregation.

This architecture is configurable so that the effect of slice aggregation and
plane fusion can be isolated under identical encoders and training settings:
- slice encoder: residual 2D CNN (``SliceResEncoder``)
- slice aggregation: ``attention`` (gated attention MIL), ``mean``, ``max`` or ``logsumexp``
- plane fusion: ``mean``, ``max``, ``concat`` or ``attention``

The gated attention pooling follows Ilse, Tomczak & Welling (2018). Using
attention for slice aggregation and/or plane fusion is an engineering choice
to be tested empirically; it is not claimed to be a novel scientific method.
"""

from __future__ import annotations

import torch
import torch.nn as nn

from research.models.blocks import GatedAttentionPool, SliceResEncoder, build_aggregator, masked_max, masked_mean


class AttentionResNet(nn.Module):
    architecture = "attention_resnet"
    family = "Residual CNN with attention slice aggregation"

    def __init__(
        self,
        planes: list[str],
        width: int = 24,
        embed_dim: int = 64,
        dropout: float = 0.15,
        aggregation: str = "attention",
        fusion: str = "mean",
        attention_dim: int = 32,
        num_labels: int = 3,
    ):
        super().__init__()
        self.planes = list(planes)
        self.aggregation = aggregation
        self.fusion = fusion
        self.embed_dim = embed_dim
        self.encoder = SliceResEncoder(width=width, embed_dim=embed_dim, dropout=dropout)
        self.aggregator = build_aggregator(aggregation, embed_dim, attention_dim)
        self.plane_attn = GatedAttentionPool(embed_dim, attention_dim) if fusion == "attention" else None
        in_dim = embed_dim * len(self.planes) if fusion == "concat" else embed_dim
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(in_dim, embed_dim),
            nn.ReLU(inplace=False),
            nn.Dropout(dropout),
            nn.Linear(embed_dim, num_labels),
        )

    def encoder_for_plane(self, plane_index: int) -> nn.Module:
        return self.encoder

    def encode_with_features(self, slices: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        b, p, s = slices.shape[:3]
        x = slices.reshape(b * p * s, 1, *slices.shape[-2:])
        feat, emb = self.encoder.forward_features(x)
        emb = emb.reshape(b, p, s, -1)
        feat = feat.reshape(b, p, s, *feat.shape[1:])
        return emb, feat

    def forward(self, slices, plane_mask, slice_mask, return_details: bool = False):
        b = slices.shape[0]
        emb, _ = self.encode_with_features(slices)
        sm = slice_mask & plane_mask.unsqueeze(-1)
        pooled, slice_weights = self.aggregator(emb, sm)  # (B, P, D)
        plane_weights = None
        if self.fusion == "mean":
            x = masked_mean(pooled, plane_mask)
        elif self.fusion == "max":
            x = masked_max(pooled, plane_mask)
        elif self.fusion == "concat":
            x = (pooled * plane_mask.unsqueeze(-1).to(pooled.dtype)).reshape(b, -1)
        elif self.fusion == "attention":
            x, plane_weights = self.plane_attn(pooled, plane_mask)
        else:
            raise ValueError(f"unknown fusion '{self.fusion}'")
        logits = self.head(x)
        if return_details:
            return logits, {
                "slice_weights": slice_weights,  # (B, P, S) when aggregation == attention, else None
                "plane_weights": plane_weights,  # (B, P) when fusion == attention, else None
                "plane_mask": plane_mask,
                "slice_mask": slice_mask,
                "aggregation": self.aggregation,
                "fusion": self.fusion,
            }
        return logits
