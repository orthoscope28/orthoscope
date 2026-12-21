# AI assistance disclosure

In line with transparency expectations for AI-related research software (for example the TRIPOD+AI statement and common journal policies), this page discloses how AI tools were used to build OrthoScope Research.

## What AI assistance was used for

- Drafting and writing source code for the research pipeline (`research/`), the API (`backend/`), the web interface (`frontend/`), tests, configuration files, documentation and container/CI files. AI coding assistants were used to help build the platform, including version 2.0.0 (registries, anatomy explorer, analytics, owner console, design system and documentation).
- Drafting prose for documentation pages, model-card templates, code comments and user-interface labels.
- Review and debugging assistance during development (for example code review passes and test failure diagnosis).

## What AI assistance was not used for

- **No data was generated or labelled by an AI model.** The synthetic fixture is produced by deterministic procedural code in `research/data/synthetic.py`; its planted signals are simple geometric intensity patterns, not outputs of a generative model. Real MRNet labels come from the original dataset publication, not from an AI tool used here.
- **No results were invented.** Every metric shown in the platform is computed from stored runs and artifacts. No AI model writes or edits research results; the pipeline computes them. The code rejects missing data rather than filling in placeholders. The analytics, feedback and coverage summaries are computed from stored rows and local state.
- **No clinical content.** The platform does not give diagnoses, treatment advice, or patient-specific interpretations.

## Human responsibility

The persons who publish or deploy an instance of this platform are responsible for its content, for verifying the code and results, and for complying with dataset agreements (including the Stanford Research Use Agreement for MRNet and the MURA data use agreement). AI-generated code can contain errors; independent review, the test suite and careful reading of results remain necessary. AI assistance is disclosed in the repository history and in this page.

## Reporting errors

If you find an error in the code, documentation or reported numbers, please open an issue or use the feedback form. Corrections are welcome and will be recorded in the repository history.
