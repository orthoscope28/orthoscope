"""Model B — MRNet-style multi-plane classifier.

What follows the published MRNet methodology (Bien et al., PLoS Medicine 2018):
- One 2D convolutional feature extractor processes each slice independently.
- Spatial global pooling turns each slice into a feature vector.
- Max pooling across slices produces one feature vector per anatomical plane.
- The three planes are combined to produce exam-level predictions.

Original modifications in this implementation (NOT part of the published MRNet):
- The AlexNet backbone pre-trained on ImageNet is replaced by a small
  randomly initialised CNN that takes single-channel 96x96 slices.
- Instead of training three independent per-plane models and combining their
  predictions with logistic regression, a single network holds one encoder
  per plane and learns the fusion (concatenation + shared MLP, mean, or
  attention) jointly.
- Predictions are multi-label (independent sigmoid outputs for abnormality,
  ACL tear and meniscal tear) rather than three separately trained binary heads.
- Missing planes are handled natively with masks.
"""

from __future__ import annotations

import torch
import torch.nn as nn

from research.models.blocks import GatedAttentionPool, SliceCNNEncoder, masked_max, masked_mean


class MRNetStyle(nn.Module):
    architecture = "mrnet_style"
    family = "MRNet-style multi-plane CNN"

    def __init__(
        self,
        planes: list[str],
        width: int = 24,
        embed_dim: int = 64,
        dropout: float = 0.15,
        fusion: str = "concat",
        num_labels: int = 3,
    ):
        super().__init__()
        self.planes = list(planes)
        self.aggregation = "max"
        self.fusion = fusion
        self.embed_dim = embed_dim
        self.encoders = nn.ModuleList([SliceCNNEncoder(width=width, embed_dim=embed_dim, dropout=dropout) for _ in self.planes])
        self.plane_attn = GatedAttentionPool(embed_dim, 32) if fusion == "attention" else None
        in_dim = embed_dim * len(self.planes) if fusion == "concat" else embed_dim
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(in_dim, 64),
            nn.ReLU(inplace=False),
            nn.Dropout(dropout),
            nn.Linear(64, num_labels),
        )

    def encoder_for_plane(self, plane_index: int) -> nn.Module:
        return self.encoders[plane_index]

    def encode_with_features(self, slices: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        b, p, s = slices.shape[:3]
        embs, feats = [], []
        for plane_idx in range(p):
            x = slices[:, plane_idx].reshape(b * s, 1, *slices.shape[-2:])
            feat, emb = self.encoders[plane_idx].forward_features(x)
            embs.append(emb.reshape(b, s, -1))
            feats.append(feat.reshape(b, s, *feat.shape[1:]))
        return torch.stack(embs, dim=1), torch.stack(feats, dim=1)

    def forward(self, slices, plane_mask, slice_mask, return_details: bool = False):
        b = slices.shape[0]
        emb, _ = self.encode_with_features(slices)  # (B, P, S, D)
        sm = slice_mask & plane_mask.unsqueeze(-1)
        pooled = masked_max(emb, sm)  # (B, P, D) — max pooling across slices
        plane_weights = None
        if self.fusion == "concat":
            x = (pooled * plane_mask.unsqueeze(-1).to(pooled.dtype)).reshape(b, -1)
        elif self.fusion == "mean":
            x = masked_mean(pooled, plane_mask)
        elif self.fusion == "attention":
            x, plane_weights = self.plane_attn(pooled, plane_mask)
        else:
            raise ValueError(f"unknown fusion '{self.fusion}'")
        logits = self.head(x)
        if return_details:
            return logits, {
                "slice_weights": None,
                "plane_weights": plane_weights,
                "plane_mask": plane_mask,
                "slice_mask": slice_mask,
                "aggregation": self.aggregation,
                "fusion": self.fusion,
            }
        return logits
