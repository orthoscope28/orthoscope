"""Explainability tools (Grad-CAM + slice influence)."""
from research.explainability.gradcam import (  # noqa: F401
    EXPLAIN_DISCLAIMER,
    compute_gradcam_for_exam,
    run_explainability,
    select_gallery_cases,
)
