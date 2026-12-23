"""Model D — multi-view radiograph CNN for study-level binary classification.

Each radiograph view is encoded by one shared small CNN; view embeddings are
pooled with a masked aggregator (mean, max, logsumexp or gated attention) and a
small MLP head outputs one logit for the study-level ``abnormal`` label. Views
are independent images: order carries no meaning, missing views are masked, and
a single-view study is valid. A study-level label is not a fracture site and is
not a verified finding on every image.
"""
from __future__ import annotations

import torch
import torch.nn as nn

from research.models.blocks import SliceCNNEncoder, build_aggregator, masked_mean


class XrayMultiViewCNN(nn.Module):
    architecture = "xray_multiview_cnn"
    family = "Multi-view radiograph CNN"

    def __init__(
        self,
        planes: list[str] | None = None,
        width: int = 16,
        embed_dim: int = 32,
        dropout: float = 0.15,
        aggregation: str = "mean",
        fusion: str = "mean",
        num_labels: int = 1,
    ):
        super().__init__()
        self.planes = list(planes or ["frontal"])
        self.aggregation = aggregation if aggregation in ("mean", "max", "logsumexp", "attention") else "mean"
        self.fusion = "mean"
        self.embed_dim = int(embed_dim)
        self.encoder = SliceCNNEncoder(width=int(width), embed_dim=int(embed_dim), dropout=dropout)
        self.aggregator = build_aggregator(self.aggregation, int(embed_dim))
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(int(embed_dim), 64),
            nn.ReLU(inplace=False),
            nn.Dropout(dropout),
            nn.Linear(64, int(num_labels)),
        )

    def encoder_for_plane(self, plane_index: int) -> nn.Module:
        return self.encoder

    def encode_with_features(self, slices: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        """Encode views. ``slices`` has shape (B, P, V, 1, H, W) like the MRI models (P = 1 frontal plane)."""
        b, p, v = slices.shape[:3]
        x = slices.reshape(b * p * v, 1, *slices.shape[-2:])
        feat, emb = self.encoder.forward_features(x)
        emb = emb.reshape(b, p, v, -1)
        feat = feat.reshape(b, p, v, *feat.shape[1:])
        return emb, feat

    def forward(self, slices, plane_mask, slice_mask, return_details: bool = False):
        emb, _ = self.encode_with_features(slices)
        view_mask = slice_mask & plane_mask.unsqueeze(-1)
        pooled, view_weights = self.aggregator(emb, view_mask)  # (B, P, D)
        study = masked_mean(pooled, plane_mask)  # (B, D); P = 1 for radiographs
        logits = self.head(study)
        if return_details:
            return logits, {
                "slice_weights": view_weights,  # (B, P, V) when aggregation == attention, else None
                "view_weights": view_weights,
                "plane_weights": None,
                "plane_mask": plane_mask,
                "slice_mask": slice_mask,
                "aggregation": self.aggregation,
                "fusion": self.fusion,
            }
        return logits
