"""Model A — baseline slice-CNN classifier with global slice pooling."""
from __future__ import annotations

import torch
import torch.nn as nn

from research.models.blocks import SliceCNNEncoder, build_aggregator


class BaselineSliceCNN(nn.Module):
    """Shared 2D slice CNN, pooled over slices within each plane, then averaged over planes.

    The same encoder processes every slice of every anatomical plane. Slice
    embeddings are aggregated with masked mean pooling (or masked max pooling)
    inside each plane; plane vectors are averaged over the planes that are
    available for the exam. A linear layer outputs one logit per label.
    """

    architecture = "baseline_cnn"
    family = "Baseline slice CNN"

    def __init__(
        self,
        planes: list[str],
        width: int = 24,
        embed_dim: int = 64,
        dropout: float = 0.15,
        aggregation: str = "mean",
        num_labels: int = 3,
    ):
        super().__init__()
        self.planes = list(planes)
        self.aggregation = aggregation
        self.fusion = "mean"
        self.embed_dim = embed_dim
        self.encoder = SliceCNNEncoder(width=width, embed_dim=embed_dim, dropout=dropout)
        self.aggregator = build_aggregator(aggregation, embed_dim)
        self.head = nn.Sequential(nn.Dropout(dropout), nn.Linear(embed_dim, num_labels))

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
        emb, _ = self.encode_with_features(slices)
        sm = slice_mask & plane_mask.unsqueeze(-1)
        pooled, weights = self.aggregator(emb, sm)  # (B, P, D)
        pm = plane_mask.unsqueeze(-1).to(pooled.dtype)
        exam = (pooled * pm).sum(dim=1) / pm.sum(dim=1).clamp(min=1.0)
        logits = self.head(exam)
        if return_details:
            return logits, {
                "slice_weights": weights,  # (B, P, S) for attention pooling, else None
                "plane_weights": None,
                "plane_mask": plane_mask,
                "slice_mask": slice_mask,
                "aggregation": self.aggregation,
                "fusion": self.fusion,
            }
        return logits
