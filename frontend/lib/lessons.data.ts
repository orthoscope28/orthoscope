/**
 * Lesson catalog for the public educational edition (OrthoScope 2.0).
 *
 * Eighteen interactive lessons use assets that exist in the public edition:
 * the three synthetic knee MRI examinations in the Research workspace, the
 * matched model comparison, and the real public reference material (X-rays,
 * MRI slices, three highlighted X-rays, two labelled volumes, compare presets
 * and documented cases). Lessons about MRI, planes, modalities, fractures and
 * normal variants now point at real public images wherever one exists; the
 * synthetic phantom is only used for software and model lessons.
 *
 * The three original lesson ids ("slices", "preprocessing", "overlay") keep
 * their exact option ids, order and correct answers so stored progress from
 * earlier versions stays valid. Earlier lesson ids and quiz option ids never
 * change; new lessons are appended with new ids.
 */

export type CatalogLessonId =
  | "mri_basics"
  | "planes"
  | "slices"
  | "modalities"
  | "anatomy_basics"
  | "joints"
  | "perspectives"
  | "preprocessing"
  | "model_basics"
  | "aggregation"
  | "overlay"
  | "validation"
  | "shoulder_labrum"
  | "mri_weighting"
  | "knee_ligaments"
  | "fracture_xray_ct"
  | "volumetric_planes"
  | "normal_abnormal";

export type LessonLevel = "Beginner" | "Intermediate" | "Advanced";

export interface QuizOption {
  id: string;
  label: string;
}

export interface LessonQuiz {
  question: string;
  options: QuizOption[];
  correct: string;
  feedback: Record<string, string>;
  success: string;
}

export interface LessonReference {
  label: string;
  url?: string;
}

export interface LessonContent {
  id: CatalogLessonId;
  order: number;
  title: string;
  shortTitle: string;
  level: LessonLevel;
  minutes: number;
  objective: string;
  explanation: string[];
  activityTitle: string;
  activitySteps: string[];
  quiz: LessonQuiz;
  references: LessonReference[];
  next: CatalogLessonId;
}

export const LESSON_CATALOG: LessonContent[] = [
  {
    id: "mri_basics",
    order: 1,
    title: "What is an MRI?",
    shortTitle: "MRI basics",
    level: "Beginner",
    minutes: 4,
    objective:
      "Explain in plain words what an MRI scanner measures, why tissues look different, and why one examination is a stack of slices.",
    explanation: [
      "MRI stands for magnetic resonance imaging. An MRI scanner uses a strong magnet, magnetic field gradients and short radiofrequency pulses. It does not use ionising radiation such as X-rays. Hydrogen nuclei in water and fat inside the body respond to the pulses, and the scanner detects the returning signal.",
      "Different tissues return different signal strengths, so the image shows contrast between tissues. Pulse settings called weighting (for example T1-weighted or T2-weighted) change which tissues look bright or dark. The scanner does not take a single photograph: it builds a series of thin two-dimensional slices, and together those slices describe a three-dimensional volume.",
      "You can move through those slices, change the viewing plane, and compare what a model receives. The Research workspace uses computer-generated synthetic phantom scans to test software. That phantom is not a real patient scan. The public reference images in Explore, Compare and Cases are real X-rays, CT and MRI; use those to learn anatomy."
    ],
    activityTitle: "Look at one slice, then the whole stack",
    activitySteps: [
      "Open the Imaging Workspace and keep a simulated knee exam selected.",
      "Press the Sagittal, Coronal and Axial plane tabs. Each loads a different series from the same synthetic exam.",
      "Move the slice slider from the first slice to the last. The plane stays the same while the slice position changes.",
      "Switch the view to Model input and compare how many slices the model receives with the Original view."
    ],
    quiz: {
      question: "What does an MRI scanner measure to form an image?",
      options: [
        { id: "radio-signals", label: "Radio signals from hydrogen nuclei after a magnetic field and radiofrequency pulses." },
        { id: "xray-absorption", label: "How strongly tissue absorbs X-rays." },
        { id: "sound-echoes", label: "Echoes of sound waves bouncing off bones." },
        { id: "skin-temperature", label: "Temperature differences at the skin surface." }
      ],
      correct: "radio-signals",
      feedback: {
        "radio-signals": "Yes. A strong magnet and radiofrequency pulses make hydrogen nuclei emit a signal that the scanner detects. No ionising radiation is used.",
        "xray-absorption": "Not quite. Absorbing X-rays describes CT and radiography, not MRI.",
        "sound-echoes": "Not quite. Sound waves are used in ultrasound, not MRI.",
        "skin-temperature": "Not quite. MRI uses magnetic resonance signals, not surface temperature."
      },
      success: "MRI uses magnetic fields and radiofrequency signals from hydrogen nuclei to build slice images."
    },
    references: [
      {
        label: "National Institute of Biomedical Imaging and Bioengineering (NIBIB). Magnetic Resonance Imaging (MRI).",
        url: "https://www.nibib.nih.gov/science-education/science-topics/magnetic-resonance-imaging-mri"
      },
      {
        label: "Haacke EM, Brown RW, Thompson MR, Venkatesan R. Magnetic Resonance Imaging: Physical Principles and Sequence Design. Wiley; 1999."
      },
      {
        label: "OpenStax. Anatomy and Physiology 2e.",
        url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction"
      }
    ],
    next: "planes"
  },
  {
    id: "planes",
    order: 2,
    title: "Understanding anatomical planes",
    shortTitle: "Planes",
    level: "Beginner",
    minutes: 5,
    objective:
      "Name the sagittal, coronal and axial planes and state which direction each plane divides.",
    explanation: [
      "A plane is a flat cut through a three-dimensional body or volume. Anatomists use three standard planes relative to the body in the standard anatomical position. The sagittal plane divides the body into left and right parts. A midsagittal cut passes through the middle and divides left from right almost equally.",
      "The coronal plane divides the body into front (anterior) and back (posterior) parts. The axial plane, also called the transverse plane, divides the body into top (superior) and bottom (inferior) parts.",
      "In an MRI viewer, each plane usually shows a separate series of slices. Switching plane loads another series, not just the next slice. In the Research workspace the planes are reformats of a synthetic fixture, so there the labels describe geometry, not patient anatomy. Explore also has a real CT volume (Abdomen and pelvis, Torso CT) whose axial, coronal and sagittal planes are true reformats of one real scan."
    ],
    activityTitle: "Switch planes and predict the change",
    activitySteps: [
      "Open the Imaging Workspace on a simulated knee exam.",
      "Start on the Sagittal tab. Before you click, predict which direction the cut divides: left from right, or front from back?",
      "Click Coronal and then Axial. Look at how the outline of the phantom changes in each plane.",
      "Then open Explore, choose Abdomen and pelvis, open Torso CT and switch on All three to see real reformats of one scan.",
      "Return to Sagittal and confirm that you can explain the three plane names in your own words."
    ],
    quiz: {
      question: "Which plane divides the body into left and right parts?",
      options: [
        { id: "coronal", label: "Coronal plane." },
        { id: "sagittal", label: "Sagittal plane." },
        { id: "axial", label: "Axial (transverse) plane." },
        { id: "oblique", label: "Oblique plane." }
      ],
      correct: "sagittal",
      feedback: {
        coronal: "Not quite. The coronal plane divides front from back.",
        sagittal: "Yes. The sagittal plane divides left from right; a midsagittal cut runs near the midline.",
        axial: "Not quite. The axial plane divides top from bottom.",
        oblique: "Not quite. An oblique plane is any tilted plane, not one of the three standard planes."
      },
      success: "Sagittal divides left and right, coronal divides front and back, and axial divides top and bottom."
    },
    references: [
      {
        label: "OpenStax. Anatomy and Physiology 2e, anatomical terminology and planes.",
        url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction"
      },
      {
        label: "Haacke EM, Brown RW, Thompson MR, Venkatesan R. Magnetic Resonance Imaging: Physical Principles and Sequence Design. Wiley; 1999."
      }
    ],
    next: "slices"
  },
  {
    id: "slices",
    order: 3,
    title: "Navigating a stack of slices",
    shortTitle: "Slices",
    level: "Beginner",
    minutes: 5,
    objective:
      "Move through one knee series and switch plane. See the difference between moving through a stack and loading another series.",
    explanation: [
      "A knee MRI examination is a stack of two-dimensional slices. Moving the slice slider stays inside the current series. Changing the plane loads a different series with its own slice numbering.",
      "Switching to Model input shows only the retained slices and transform that the selected run received, so the slice count can be smaller than in the Original view.",
      "The simulated knee fixture is computer-generated. Use it to learn the viewer controls, not to identify real anatomy."
    ],
    activityTitle: "Move through one series",
    activitySteps: [
      "In the workspace, keep the plane on Sagittal and move the slider one slice at a time.",
      "Watch the slice counter and notice that the plane label does not change.",
      "Switch the plane to Coronal. This is a different series, so the slice numbering starts again.",
      "Switch to Model input and read the slice label that maps model slices back to original slices."
    ],
    quiz: {
      question: "You moved the slice slider. What changed?",
      options: [
        { id: "same-plane", label: "The same plane stayed open and the slice position moved." },
        { id: "new-plane", label: "The scan switched to a different anatomical plane." },
        { id: "both-same-stack", label: "Both the plane and the slice position stayed the same." },
        { id: "other-patient", label: "A different examination was loaded." }
      ],
      correct: "same-plane",
      feedback: {
        "same-plane": "Yes. The slider moves through slices of one series. Switching plane loads a different series, and a different exam is a different case.",
        "new-plane": "Not quite. Plane buttons change the series. The slice slider stays inside the current plane.",
        "both-same-stack": "Not quite. The slice position did change while the plane stayed the same.",
        "other-patient": "Not quite. The examination stayed the same. Only the slice position moved."
      },
      success: "The slider moves inside one series; changing plane loads another series."
    },
    references: [
      {
        label: "Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging (MRNet). PLoS Medicine. 2018;15(11):e1002686.",
        url: "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.1002686"
      },
      {
        label: "National Institute of Biomedical Imaging and Bioengineering (NIBIB). Magnetic Resonance Imaging (MRI).",
        url: "https://www.nibib.nih.gov/science-education/science-topics/magnetic-resonance-imaging-mri"
      }
    ],
    next: "modalities"
  },
  {
    id: "modalities",
    order: 4,
    title: "CT, MRI and X-ray: what is different?",
    shortTitle: "CT, MRI, X-ray",
    level: "Beginner",
    minutes: 5,
    objective:
      "Describe how CT, MRI and X-ray images are formed, and explain why they cannot be treated as interchangeable.",
    explanation: [
      "CT (computed tomography) uses a rotating X-ray tube and detectors around the body. It measures how strongly tissue attenuates X-rays from many angles and reconstructs cross-sectional slices. Attenuation is reported in Hounsfield units (HU), with water at about 0 HU and air at about -1000 HU. CT is fast and shows bone well, but it uses ionising radiation.",
      "MRI uses a strong magnet and radiofrequency pulses, with no ionising radiation. It gives strong contrast between soft tissues and can show slices in any plane, but scans take longer and some implants or conditions need careful screening.",
      "An X-ray radiograph is a single two-dimensional projection of a body part onto a detector. Structures overlap along the beam path, so depth is lost. It uses ionising radiation and is fast and low-dose.",
      "A 2D X-ray must never be turned into artificial MRI slices: they are different measurements. The model exercise in this public edition uses synthetic knee MRI images only. Real public normal-anatomy X-rays, CT and MRI images are in Explore, Compare and the Reference gallery, and documented pathology cases are on the Cases page. They are never used as model inputs."
    ],
    activityTitle: "Match each property to MRI, CT or X-ray",
    activitySteps: [
      "In the modality challenge below, read each property card.",
      "Choose MRI, CT or X-ray for every card.",
      "Check your answers and read the explanation for each property.",
      "Open the simulated knee MRI workspace and find the label that says the scan is simulated and not a patient scan."
    ],
    quiz: {
      question: "Which statement about CT and MRI is correct?",
      options: [
        { id: "ct-xrays", label: "CT uses X-rays and reports attenuation in Hounsfield units; MRI uses magnetic fields and radiofrequency signals." },
        { id: "mri-ionising", label: "MRI uses ionising radiation, whereas CT uses magnets." },
        { id: "xray-slices", label: "A single X-ray image is a stack of cross-sectional slices." },
        { id: "same-contrast", label: "CT, MRI and X-ray show the same tissue contrast and can replace each other." }
      ],
      correct: "ct-xrays",
      feedback: {
        "ct-xrays": "Yes. CT measures X-ray attenuation in Hounsfield units. MRI uses magnetic fields and radiofrequency signals, with no ionising radiation.",
        "mri-ionising": "Not quite. It is the other way round: CT uses ionising X-rays; MRI does not.",
        "xray-slices": "Not quite. A radiograph is a single 2D projection; overlapping structures are superimposed.",
        "same-contrast": "Not quite. Each method measures something different and gives different tissue contrast."
      },
      success: "CT uses X-rays and Hounsfield units, MRI uses magnetic fields and radiofrequency signals, and an X-ray is a 2D projection."
    },
    references: [
      {
        label: "National Institute of Biomedical Imaging and Bioengineering (NIBIB). Magnetic Resonance Imaging (MRI).",
        url: "https://www.nibib.nih.gov/science-education/science-topics/magnetic-resonance-imaging-mri"
      },
      {
        label: "Hounsfield GN. Computed transverse axial scanning (tomography): Part 1. Description of system. British Journal of Radiology. 1973;46(552):1016-1022."
      },
      {
        label: "Rajpurkar P, Irvin J, Bagul A, et al. MURA: Large Dataset for Abnormality Detection in Musculoskeletal Radiographs. arXiv:1712.06957.",
        url: "https://arxiv.org/abs/1712.06957"
      }
    ],
    next: "anatomy_basics"
  },
  {
    id: "anatomy_basics",
    order: 5,
    title: "Identifying anatomical structures",
    shortTitle: "Anatomy basics",
    level: "Intermediate",
    minutes: 6,
    objective:
      "Use the Anatomy Explorer to find a structure by common or scientific name and tell reference entries from structures with viewable imaging.",
    explanation: [
      "Many structures have a common name and a scientific (Latin-derived) name. For example, the knee joint is also called articulatio genus, and the kneecap is the patella. The Anatomy Explorer lets you search both.",
      "The explorer is a reference index: each of its 54 entries states whether this edition has a viewable example. Many link to simulated knee MRI cases or public reference X-rays, CT slices and MRI slices from Wikimedia Commons; the rest are Reference only because no linked public image covers them yet. The schematic body map shows roughly where structures sit; it is simplified and not to scale.",
      "Do not learn anatomy from the synthetic knee phantom in the Research workspace. It is a test pattern made for software checks and does not represent authentic anatomy. Use the Anatomy Explorer, Explore and the public reference images instead. The anatomical text has not yet been reviewed by a qualified clinician or anatomist."
    ],
    activityTitle: "Find and compare three structures",
    activitySteps: [
      "Open the Anatomy Explorer and search for 'knee'. Select Knee joint.",
      "Read its Available views tags: simulated knee MRI cases plus public reference knee X-rays and knee MRI slices are linked. Only the simulated cases have model heatmaps.",
      "Turn on the Available imaging filter and note how many structures remain.",
      "Search for 'patella' and then 'scaphoid'. Compare which structures have linked examples and which are Reference only."
    ],
    quiz: {
      question: "What does the 'Reference only' label mean for a structure in the Anatomy Explorer?",
      options: [
        { id: "broken-image", label: "Its image is broken and will load later." },
        { id: "no-view", label: "It is listed for anatomical orientation, but this edition has no viewable image for it." },
        { id: "hidden-patient", label: "It has private patient images that only the owner can see." },
        { id: "not-real", label: "Its anatomy is not real." }
      ],
      correct: "no-view",
      feedback: {
        "broken-image": "Not quite. Nothing is broken. The label describes what this edition includes, not a loading error.",
        "no-view": "Yes. The structure is indexed for orientation, but no cleared, reviewed image for it is included in this edition.",
        "hidden-patient": "Not quite. This edition has no patient-uploaded images; public reference X-rays, CT and MRI come from Wikimedia Commons.",
        "not-real": "Not quite. The structure is a real anatomical entry; only its viewable imaging is absent."
      },
      success: "Reference only means the entry is listed for orientation but has no viewable image in this edition."
    },
    references: [
      {
        label: "OpenStax. Anatomy and Physiology 2e.",
        url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction"
      },
      {
        label: "Standring S, ed. Gray's Anatomy: The Anatomical Basis of Clinical Practice. 42nd ed. Elsevier; 2020."
      }
    ],
    next: "joints"
  },
  {
    id: "joints",
    order: 6,
    title: "Understanding joints and surrounding tissues",
    shortTitle: "Joints",
    level: "Intermediate",
    minutes: 6,
    objective:
      "Describe the roles of bone, cartilage, menisci, ligaments and tendons around a synovial joint, using the knee as the example.",
    explanation: [
      "A joint is a place where two or more bones meet. The knee is a synovial joint. The femur (thigh bone), tibia (shin bone) and patella (kneecap) meet there, and each bone end is covered by smooth articular cartilage that reduces friction.",
      "The menisci are pads of fibrocartilage between the femur and tibia that spread load and help the joint move smoothly. Ligaments connect bone to bone and guide and limit movement; in the knee these include the anterior and posterior cruciate ligaments (ACL, PCL) and the medial and lateral collateral ligaments (MCL, LCL). Tendons connect muscle to bone and transmit force, such as the quadriceps tendon and the patellar tendon. The joint capsule and synovial fluid reduce friction.",
      "These names describe general anatomy, not a diagnosis. The explorer has entries for the knee joint and for ligaments, menisci, cartilage and tendons. The synthetic knee phantom does not reliably show these soft tissues, so use the explorer's reference entries to learn their names and roles."
    ],
    activityTitle: "Map the knee's support tissues",
    activitySteps: [
      "Open the Anatomy Explorer and select Knee joint.",
      "Use the Related structures links to open Menisci, Ligaments, Cartilage and Tendons.",
      "For each entry, note whether it is bone, joint, group or soft tissue, and read its description.",
      "Open Explore, choose Knee and look at the knee X-ray and the knee MRI. The Workspace phantom is only a test pattern, not a real anatomical specimen."
    ],
    quiz: {
      question: "Which description matches a meniscus?",
      options: [
        { id: "muscle-to-bone", label: "A tough band that connects muscle to bone." },
        { id: "covers-bone-ends", label: "A smooth layer that covers the ends of bones." },
        { id: "pad-cartilage", label: "A pad of fibrocartilage between two bone surfaces that helps spread load." },
        { id: "bone-to-bone", label: "A band that connects bone to bone." }
      ],
      correct: "pad-cartilage",
      feedback: {
        "muscle-to-bone": "Not quite. That describes a tendon.",
        "covers-bone-ends": "Not quite. That describes articular cartilage.",
        "pad-cartilage": "Yes. A meniscus is fibrocartilage between bone surfaces; in the knee it helps spread load and improve fit.",
        "bone-to-bone": "Not quite. That describes a ligament."
      },
      success: "Menisci are fibrocartilage pads between bone surfaces; tendons connect muscle to bone, ligaments connect bone to bone, and articular cartilage covers bone ends."
    },
    references: [
      {
        label: "OpenStax. Anatomy and Physiology 2e, joints and skeletal system.",
        url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction"
      },
      {
        label: "Standring S, ed. Gray's Anatomy: The Anatomical Basis of Clinical Practice. 42nd ed. Elsevier; 2020."
      }
    ],
    next: "perspectives"
  },
  {
    id: "perspectives",
    order: 7,
    title: "Comparing imaging perspectives",
    shortTitle: "Perspectives",
    level: "Intermediate",
    minutes: 5,
    objective:
      "Explain why the same anatomy looks different in sagittal, coronal and axial planes and why all three are useful.",
    explanation: [
      "A three-dimensional structure looks different depending on the direction of the cut. A plane along the length of a structure shows its long outline, while a plane across it shows a cross-section. That is why one view can hide a feature that another shows clearly.",
      "In this viewer, the Sagittal, Coronal and Axial tabs each load a separate series. Slice numbers do not match one-to-one between planes: slice 10 in Coronal is not the same location as slice 10 in Sagittal. Within one plane, the slice slider moves through the stack.",
      "In the Research workspace the planes are reformats of a synthetic fixture. Explore also shows a real CT volume in three planes (Abdomen and pelvis, Torso CT). Reading all three planes together from one volume is a basic habit in radiology, but it does not replace review by a qualified professional."
    ],
    activityTitle: "Compare the same exam in three planes",
    activitySteps: [
      "Open the Imaging Workspace and choose one simulated knee exam.",
      "In the Sagittal tab, move to a middle slice and observe the outline of the phantom. Then open Explore's Torso CT volume and move the crosshair: the other two planes follow the same point.",
      "Switch to Coronal and then Axial, and move to a middle slice in each. Each plane cuts the volume in a different direction.",
      "Switch back to Sagittal and confirm that the series label and slice count belong to that plane."
    ],
    quiz: {
      question: "Why can the same structure look different in a coronal slice and a sagittal slice?",
      options: [
        { id: "new-exam", label: "Because the app loads a different simulated examination for each plane." },
        { id: "same-numbers", label: "Because slice numbers match one-to-one across planes, so the images should look identical." },
        { id: "different-cut", label: "Because each plane cuts the volume in a different direction, showing a different cross-section of the same volume." },
        { id: "one-is-wrong", label: "Because one of the two planes is always displayed incorrectly." }
      ],
      correct: "different-cut",
      feedback: {
        "new-exam": "Not quite. All three planes belong to the same examination; only the cutting direction changes.",
        "same-numbers": "Not quite. Slice numbers are local to each series and do not map one-to-one between planes.",
        "different-cut": "Yes. A coronal cut and a sagittal cut pass through the volume in different directions, so they show different cross-sections.",
        "one-is-wrong": "Not quite. Both planes are valid views of the same volume."
      },
      success: "Each plane cuts the volume in a different direction, so a structure can look different in each view."
    },
    references: [
      {
        label: "OpenStax. Anatomy and Physiology 2e, anatomical planes.",
        url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction"
      },
      {
        label: "Haacke EM, Brown RW, Thompson MR, Venkatesan R. Magnetic Resonance Imaging: Physical Principles and Sequence Design. Wiley; 1999."
      }
    ],
    next: "preprocessing"
  },
  {
    id: "preprocessing",
    order: 8,
    title: "What did preprocessing change?",
    shortTitle: "Preprocessing",
    level: "Intermediate",
    minutes: 6,
    objective:
      "Compare the same source slice before and after preprocessing, read the real dimensions, and ask what information may be lost.",
    explanation: [
      "Before an image reaches a model, a preprocessing pipeline changes it. In this project that can include resizing the image, rescaling intensity values (for example with percentile limits), and keeping only a subset of slices (subsampling).",
      "The result is the exact model input: a tensor (a numbered array of pixel values) whose shape and slice count can differ from the stored Original series. The same source slice may appear at a different model slice position.",
      "Preprocessing does not know or remove a diagnosis. It is arithmetic on pixels, and it can discard detail. Looking at Original, Processed preview and Model input side by side helps you judge what the model actually received. The images here are synthetic."
    ],
    activityTitle: "Compare Original, Processed and Model input",
    activitySteps: [
      "Open the Imaging Workspace and choose view Original. Note the slice count.",
      "Switch to Processed preview and compare the same region. The resize and intensity scaling change the image.",
      "Switch to Model input and read the caption such as 'Model slice 4 of 6 · original slice 6 of 10'.",
      "Return to Original and check that the source slice is still available there."
    ],
    quiz: {
      question: "What can preprocessing change about the same source slice?",
      options: [
        { id: "format-only", label: "Only the file format changes; the image is otherwise identical." },
        { id: "diagnosis-removed", label: "It removes any diagnosis information from the scan." },
        { id: "detail-intensity-slices", label: "Spatial detail, intensity range and the number of slices can all change." },
        { id: "brighter-only", label: "It only makes the image brighter." }
      ],
      correct: "detail-intensity-slices",
      feedback: {
        "format-only": "Not quite. Preprocessing resizes, rescales intensities and can keep fewer slices, not just change the format.",
        "diagnosis-removed": "Not quite. Preprocessing is arithmetic on pixels. It does not know or remove a diagnosis.",
        "detail-intensity-slices": "Yes. Resizing changes spatial detail, percentile scaling changes intensity, and even subsampling keeps fewer slices.",
        "brighter-only": "Not quite. Intensity scaling is only one of several changes; resizing and slice subsampling also happen."
      },
      success: "Preprocessing changes spatial detail, intensity range and the number of slices."
    },
    references: [
      {
        label: "Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging (MRNet). PLoS Medicine. 2018;15(11):e1002686.",
        url: "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.1002686"
      },
      {
        label: "Goodfellow I, Bengio Y, Courville A. Deep Learning. MIT Press; 2016."
      }
    ],
    next: "model_basics"
  },
  {
    id: "model_basics",
    order: 9,
    title: "How imaging classification models work",
    shortTitle: "Model basics",
    level: "Advanced",
    minutes: 6,
    objective:
      "Trace the path from a stack of slices to one exam-level score, and explain why the aggregation step matters.",
    explanation: [
      "A model that reads one slice sees only a two-dimensional image. To classify a whole examination, the model must combine information from many slices. Here is the usual path: the input is a tensor of selected preprocessed slices with shape such as slices x height x width; a convolutional encoder turns each slice into features; an aggregation step combines the slice features; a classification head outputs one score per label; a threshold turns the score into a yes/no decision.",
      "The threshold is a choice, not part of the image. A score of 0.6 is above a 0.5 threshold, while the same score is below a 0.7 threshold. Reports should state the threshold used.",
      "This project asks one controlled question: does attention-based slice aggregation change exam-level classification compared with mean pooling when the encoder, data, splits and seed are held fixed? All stored scores here come from a small synthetic fixture. They show the software works, not clinical performance."
    ],
    activityTitle: "Follow one exam through the model",
    activitySteps: [
      "Open Model Comparison and find the matched pair where only the aggregation method changes.",
      "Read the scope note: all scores come from the small synthetic fixture.",
      "Open the Imaging Workspace, switch to Model input, and read the number of slices the model receives.",
      "Find a stored model score and its threshold. Ask: which step combined the slices into one exam-level score?"
    ],
    quiz: {
      question: "Which step turns a stack of slice features into one exam-level score?",
      options: [
        { id: "encoder", label: "The convolutional encoder alone." },
        { id: "heatmap", label: "The heatmap." },
        { id: "resizing", label: "Resizing the slices." },
        { id: "aggregation-head", label: "The aggregation step followed by the classification head." }
      ],
      correct: "aggregation-head",
      feedback: {
        encoder: "Not quite. The encoder produces features per slice; the slices still need to be combined.",
        heatmap: "Not quite. A heatmap is a visualization drawn after the model has produced a score.",
        resizing: "Not quite. Resizing is part of preprocessing and happens before the model.",
        "aggregation-head": "Yes. Aggregation combines the slice features (for example by mean pooling or attention) and the head turns that combined vector into a score."
      },
      success: "The encoder describes slices, the aggregation step combines them, and the head outputs the exam-level score."
    },
    references: [
      {
        label: "Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging (MRNet). PLoS Medicine. 2018;15(11):e1002686.",
        url: "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.1002686"
      },
      {
        label: "Rajpurkar P, Irvin J, Bagul A, et al. MURA: Large Dataset for Abnormality Detection in Musculoskeletal Radiographs. arXiv:1712.06957.",
        url: "https://arxiv.org/abs/1712.06957"
      }
    ],
    next: "aggregation"
  },
  {
    id: "aggregation",
    order: 10,
    title: "Understanding attention and aggregation",
    shortTitle: "Aggregation",
    level: "Advanced",
    minutes: 6,
    objective:
      "Contrast mean pooling with attention-based slice aggregation and explain why slice weights are not proof of clinical importance.",
    explanation: [
      "Mean pooling is the simple baseline: it gives every retained slice the same weight and averages their features. It is easy to reproduce, but a few uninformative or misleading slices can dilute the signal.",
      "Attention-based aggregation learns a weight for each slice and forms a weighted average. The weights are usually normalised so they sum to one. This lets a model emphasise some slices more than others, but the weights are learned from the training data. They can reflect artefacts, scanner patterns or shortcuts, and they do not prove where disease is.",
      "The matched comparison in this project keeps the encoder, data, splits and seed fixed and changes only the aggregation method. On a small synthetic fixture, any difference describes that fixture only. It is not evidence about real patients."
    ],
    activityTitle: "Compare two ways to combine slices",
    activitySteps: [
      "Open Model Comparison and confirm that the two runs in the matched pair use the same encoder, data, splits and seed.",
      "Look at both models' scores for the same synthetic exams.",
      "In the Workspace, open an exam and turn on a verified heatmap for one model, then compare it with the other model's heatmap where available.",
      "Ask whether the slice weights explain clinical importance, or only how this model combined features on synthetic data."
    ],
    quiz: {
      question: "What is the main difference between mean pooling and attention-based slice aggregation?",
      options: [
        { id: "different-data", label: "Attention uses real patient images while mean pooling uses synthetic images." },
        { id: "proves-injury", label: "Attention weights prove where an injury is located." },
        { id: "learned-weights", label: "Attention assigns a learned weight to each slice before averaging; mean pooling weights all slices equally." },
        { id: "fewer-slices", label: "Attention models always receive fewer slices." }
      ],
      correct: "learned-weights",
      feedback: {
        "different-data": "Not quite. Both models in the matched comparison use the same synthetic data.",
        "proves-injury": "Not quite. Attention weights are learned from data and can reflect artefacts; they are not a diagnosis.",
        "learned-weights": "Yes. Attention learns a weight per slice and forms a weighted average; mean pooling averages with equal weights.",
        "fewer-slices": "Not quite. The slice count depends on preprocessing and the run setup, not on the aggregation method."
      },
      success: "Mean pooling weights every slice equally; attention learns a weight per slice, but those weights are not clinical proof."
    },
    references: [
      {
        label: "Ilse M, Tomczak JM, Welling M. Attention-based Deep Multiple Instance Learning. ICML 2018. arXiv:1802.04712.",
        url: "https://arxiv.org/abs/1802.04712"
      },
      {
        label: "Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging (MRNet). PLoS Medicine. 2018;15(11):e1002686.",
        url: "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.1002686"
      }
    ],
    next: "overlay"
  },
  {
    id: "overlay",
    order: 11,
    title: "Interpreting model heatmaps responsibly",
    shortTitle: "Heatmap",
    level: "Advanced",
    minutes: 6,
    objective:
      "Show a verified heatmap on the exact model input, then decide what the highlighted region can and cannot establish.",
    explanation: [
      "A heatmap such as Grad-CAM shows which image regions most influenced a model's score for one label. It is computed after the model has made its prediction, and it is specific to one label, one image and one model.",
      "In this app, an overlay is drawn only on the exact model input, and only after the image stack, preprocessing transform, slice indices and stored map pass verification together. If a check fails, the page explains why and no heatmap is drawn.",
      "Warm colors do not mean injury or disease. They can reflect real image patterns, dataset artefacts or shortcuts. A heatmap does not prove that a model is right, and it does not replace review by a qualified professional. The images here are synthetic."
    ],
    activityTitle: "Turn a verified heatmap on and off",
    activitySteps: [
      "Open the Workspace and choose a simulated exam with a verified overlay.",
      "Turn on Show heatmap on the exact Model input. Confirm the status message says the overlay is verified.",
      "Move through the slices. Warmer colors mark regions that influenced the model's score for the selected label.",
      "Switch the heatmap off. Describe what the overlay can and cannot tell you."
    ],
    quiz: {
      question: "What does the heatmap tell you?",
      options: [
        { id: "injury-location", label: "It marks the exact location of an injury." },
        { id: "brightest-pixel", label: "It marks the brightest pixel in the original scan." },
        { id: "score-above-half", label: "It marks every region that pushed the score above 0.5." },
        { id: "sensitivity-not-injury", label: "It shows which regions influenced this score; it does not confirm an injury." }
      ],
      correct: "sensitivity-not-injury",
      feedback: {
        "injury-location": "Not quite. A heatmap shows model sensitivity, not a verified injury location.",
        "brightest-pixel": "Not quite. Heatmap values come from the model's gradient signal, not raw pixel brightness.",
        "score-above-half": "Not quite. It does not trace a decision boundary. It shows which image regions most influenced the score for this label.",
        "sensitivity-not-injury": "Yes. The colors show what influenced this model's score. They cannot confirm an injury or make a diagnosis."
      },
      success: "A heatmap shows what influenced this model's score, not where an injury is."
    },
    references: [
      {
        label: "Selvaraju RR, Cogswell M, Das A, Vedantam R, Parikh D, Batra D. Grad-CAM: Visual Explanations from Deep Networks via Gradient-based Localization. ICCV 2017. arXiv:1610.02391.",
        url: "https://arxiv.org/abs/1610.02391"
      },
      {
        label: "Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging (MRNet). PLoS Medicine. 2018;15(11):e1002686.",
        url: "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.1002686"
      }
    ],
    next: "validation"
  },
  {
    id: "validation",
    order: 12,
    title: "Understanding validation, bias and limitations",
    shortTitle: "Validation",
    level: "Advanced",
    minutes: 6,
    objective:
      "Explain what synthetic-only evaluation can and cannot establish, and name at least three sources of bias or overstatement.",
    explanation: [
      "Results on a synthetic fixture test the software pipeline and the teaching experience. They do not show clinical performance. The phantom labels come from the generator, not from radiologists, so they cannot tell you how the model would behave on real patients.",
      "Clinical evidence would need real imaging data with clear permissions, patient-level splits to prevent leakage between training and test sets, external validation at other sites, calibration checks, subgroup and error analysis, and review by qualified readers. None of that is claimed for this edition.",
      "Bias and overstatement have common sources: small sample size, class imbalance, shortcuts or artefacts (scanner, protocol, markers, padding, resolution), distribution shift between sites, and selective reporting. Heatmaps can reflect those artefacts too. Responsible reporting states data provenance, sample sizes, metrics with uncertainty, and clear limits on what is being claimed."
    ],
    activityTitle: "Separate software checks from clinical evidence",
    activitySteps: [
      "In the evidence check below, mark each claim as 'Supported by the synthetic demo' or 'Not supported'.",
      "Open Model Comparison and read the scope note about synthetic data.",
      "Open the About page and read the limitations section.",
      "List two things a real clinical validation would still need, such as real patient data, external sites and reader review."
    ],
    quiz: {
      question: "A model reports a high AUROC on a synthetic knee fixture. What can you conclude?",
      options: [
        { id: "ready-clinic", label: "It is ready for clinical use in hospitals." },
        { id: "real-patient-proof", label: "It proves the model detects injuries in real patients." },
        { id: "software-works", label: "The software pipeline can learn and evaluate the task on that synthetic fixture; it does not show clinical performance." },
        { id: "heatmap-proof", label: "It proves the heatmaps locate disease." }
      ],
      correct: "software-works",
      feedback: {
        "ready-clinic": "Not quite. Synthetic results are not clinical evidence, and no regulator or clinical study has approved this prototype.",
        "real-patient-proof": "Not quite. No real patient images are involved in a synthetic fixture.",
        "software-works": "Yes. A synthetic fixture checks the software and teaching flow. Real-world performance needs real data, external validation and reader review.",
        "heatmap-proof": "Not quite. Metrics for classification do not prove that heatmaps locate disease."
      },
      success: "Synthetic results show that the software works on the fixture; they do not establish clinical performance."
    },
    references: [
      {
        label: "Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging (MRNet). PLoS Medicine. 2018;15(11):e1002686.",
        url: "https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.1002686"
      },
      {
        label: "Rajpurkar P, Irvin J, Bagul A, et al. MURA: Large Dataset for Abnormality Detection in Musculoskeletal Radiographs. arXiv:1712.06957.",
        url: "https://arxiv.org/abs/1712.06957"
      },
      {
        label: "Liu X, Faes L, Kale AU, et al. A comparison of deep learning performance against health-care professionals in detecting diseases from medical imaging: a systematic review and meta-analysis. Lancet Digital Health. 2019;1(6):e271-e297."
      }
    ],
    next: "shoulder_labrum"
  },
  {
    id: "shoulder_labrum",
    order: 13,
    title: "The shoulder labrum: normal variants and tears",
    shortTitle: "Shoulder labrum",
    level: "Intermediate",
    minutes: 5,
    objective:
      "Describe what the shoulder labrum does, name two normal variants that can mimic a tear, and explain what a Bankart lesion is.",
    explanation: [
      "The shoulder joint is a ball and socket. The socket (glenoid) is shallow, and a ring of cartilage called the labrum sits around its edge to make it deeper and more stable. The biceps tendon and the shoulder ligaments attach to the labrum.",
      "Some people have a labrum that looks unusual but is normal. An anterior sublabral recess is a small fluid gap between the labrum and the glenoid cartilage at the front. A Buford complex is a missing front labrum with a thick, cord-like ligament in its place. Neither is an injury.",
      "After an anterior shoulder dislocation, the front labrum can tear off the glenoid rim. This is a Bankart lesion. The same injury can dent the back of the humeral head, called a Hill-Sachs lesion. Telling a normal variant from a Bankart tear is a core skill in shoulder MRI."
    ],
    activityTitle: "Compare two normal variants with a real Bankart lesion",
    activitySteps: [
      "Open Explore, choose Shoulder and pick the MRI of the Buford complex and the MRI of the anterior sublabral recess.",
      "Open Compare and choose Shoulder labrum: normal Buford variant vs Bankart lesion. Find the arrow on each image.",
      "Open the shoulder dislocation case on the Cases page and follow how the injury happens: dislocation, Bankart lesion and Hill-Sachs lesion.",
      "Say out loud which of the three MRI findings is an injury and which two are normal variants."
    ],
    quiz: {
      question: "On shoulder MRI, which finding is a normal variant rather than a tear?",
      options: [
        { id: "buford", label: "Buford complex (absent front labrum with a cord-like ligament)." },
        { id: "bankart", label: "Bankart lesion." },
        { id: "hill-sachs", label: "Hill-Sachs lesion." },
        { id: "bony-bankart", label: "Fracture of the front glenoid rim after dislocation." }
      ],
      correct: "buford",
      feedback: {
        "buford": "Yes. A Buford complex and an anterior sublabral recess are normal variants. They must not be reported as tears.",
        "bankart": "Not quite. A Bankart lesion is a tear of the front labrum and glenoid rim after dislocation.",
        "hill-sachs": "Not quite. A Hill-Sachs lesion is a dent in the back of the humeral head caused by dislocation, so it is an injury.",
        "bony-bankart": "Not quite. That is an injury: a piece of bone pulled off the front glenoid rim."
      },
      success: "A Buford complex is a normal variant. Bankart and Hill-Sachs lesions follow dislocation."
    },
    references: [
      { label: "MRI of an anterior sublabral recess (RSatUSZ, Wikimedia Commons, CC BY-SA 3.0).", url: "https://commons.wikimedia.org/wiki/File:MRI._Anterior_sublabral_recess..jpg" },
      { label: "MRI of a Buford complex (RSatUSZ, Wikimedia Commons, CC BY-SA 3.0).", url: "https://commons.wikimedia.org/wiki/File:MRI._Buford_complex..jpg" },
      { label: "Axial MRI of a Bankart lesion (Braegel, Wikimedia Commons, CC BY-SA 3.0).", url: "https://commons.wikimedia.org/wiki/File:Bankart_L%C3%A4sion.jpg" }
    ],
    next: "mri_weighting"
  },
  {
    id: "mri_weighting",
    order: 14,
    title: "MRI weighting: T1, T2 and proton density",
    shortTitle: "MRI weighting",
    level: "Beginner",
    minutes: 5,
    objective:
      "Predict whether fluid and fat look bright or dark on T1-weighted, T2-weighted and proton density images, and explain why a Baker cyst changes brightness.",
    explanation: [
      "An MRI scanner can weight the same slice in different ways by changing the timing of its radiofrequency pulses. Weighting changes which tissues look bright and which look dark.",
      "On a T1-weighted image, fat is bright and fluid (such as cerebrospinal fluid or joint fluid) is dark. T1 gives a clear picture of anatomy. On a T2-weighted image, fluid is bright. Fluid-sensitive sequences, such as PD fat-suppressed, turn fat dark so that fluid and swelling stand out.",
      "A Baker cyst is a fluid-filled sac at the back of the knee. Because it holds fluid, it is bright on T2-weighted or fluid-sensitive images and dark on T1-weighted images. Compare the T1 and T2 brain images, and the T1 and PD fat-suppressed knee images, to see the same rule in two body parts."
    ],
    activityTitle: "Check the brightness rule on brain and knee MRI",
    activitySteps: [
      "Open Compare and choose Brain T1 vs T2. Find the ventricles in the middle of the brain on both images: dark on T1, bright on T2.",
      "Switch to Knee MRI sequences (T1-weighted vs PD fat-suppressed) and compare fat under the skin with the fluid-sensitive tissue.",
      "Open the Baker cyst case on the Cases page. Read which sequences are named and which are not.",
      "Explain in one sentence why a cyst looks bright on a fluid-sensitive sequence."
    ],
    quiz: {
      question: "A rounded structure at the back of the knee is bright on T2-weighted MRI and dark on T1-weighted MRI. What is it most likely to contain?",
      options: [
        { id: "fluid", label: "Fluid." },
        { id: "fat", label: "Fat." },
        { id: "calcium", label: "Calcium." },
        { id: "air", label: "Air." }
      ],
      correct: "fluid",
      feedback: {
        "fluid": "Yes. Fluid is bright on T2-weighted images and dark on T1-weighted images, which fits a Baker cyst.",
        "fat": "Not quite. Fat is bright on T1-weighted images and gets darker on fat-suppressed or T2-weighted images.",
        "calcium": "Not quite. Calcium and dense bone are dark on both T1 and T2.",
        "air": "Not quite. Air has no signal and looks black on every MRI sequence."
      },
      success: "Fluid is bright on T2-weighted images and dark on T1-weighted images. A Baker cyst contains fluid."
    },
    references: [
      { label: "National Institute of Biomedical Imaging and Bioengineering (NIBIB). Magnetic Resonance Imaging (MRI).", url: "https://www.nibib.nih.gov/science-education/science-topics/magnetic-resonance-imaging-mri" },
      { label: "MRI Brain T1 Axial (11) and T2 Axial (11) (511KeV, Wikimedia Commons, CC BY-SA 4.0).", url: "https://commons.wikimedia.org/wiki/File:MRI_Brain_T1_Axial_(11).jpg" },
      { label: "Baker cyst MRI (Hellerhoff, Wikimedia Commons, CC BY-SA 4.0).", url: "https://commons.wikimedia.org/wiki/File:Grosse_lobulierte_Baker-Zyste_an_typischer_Stelle_26W_-_MR_-_001.jpg" }
    ],
    next: "knee_ligaments"
  },
  {
    id: "knee_ligaments",
    order: 15,
    title: "Knee ligaments, menisci and MRI sequences",
    shortTitle: "Knee ligaments",
    level: "Intermediate",
    minutes: 6,
    objective:
      "Name the four main knee ligaments and the menisci, say what each one limits, and explain why fluid-sensitive MRI sequences help find tears.",
    explanation: [
      "Four ligaments hold the knee together. The anterior cruciate ligament (ACL) and posterior cruciate ligament (PCL) cross inside the joint and stop the tibia from sliding forward or backward. The medial collateral ligament (MCL) and lateral collateral ligament (LCL) sit on the sides and resist sideways opening.",
      "Two menisci (medial and lateral) are C-shaped pads of cartilage between the femur and tibia. They spread load and deepen the joint surface. A discoid meniscus is a normal variant shaped like a thick disc instead of a C.",
      "Ligaments and menisci are dark on MRI. Fluid-sensitive sequences such as proton density (PD) or PD fat-suppressed make fluid and swelling bright, so a tear shows as a bright line or gap inside the dark structure. This edition has a documented ACL tear and a discoid meniscus. No openly licensed PCL, MCL or LCL tear image was found for this release, so those are taught with text only."
    ],
    activityTitle: "Find the ACL on a real tear case",
    activitySteps: [
      "Open the ACL tear case on the Cases page. On the PD image, follow the diagonal dark band of the ACL from the femur to the tibia.",
      "Open Compare and choose ACL T1 vs PD. Describe how the torn ligament looks on each image.",
      "Open the discoid meniscus case and compare the dark meniscus shape with what a C-shaped meniscus should look like.",
      "On the knee X-ray in Explore, switch on outlines and find where the ACL would sit between the femur and tibia."
    ],
    quiz: {
      question: "Which knee ligament runs inside the joint from the femur to the tibia and stops the shin bone from sliding forward?",
      options: [
        { id: "acl", label: "Anterior cruciate ligament (ACL)." },
        { id: "mcl", label: "Medial collateral ligament (MCL)." },
        { id: "lcl", label: "Lateral collateral ligament (LCL)." },
        { id: "patellar", label: "Patellar tendon." }
      ],
      correct: "acl",
      feedback: {
        "acl": "Yes. The ACL crosses inside the knee joint and limits forward sliding of the tibia. The PCL does the opposite job.",
        "mcl": "Not quite. The MCL is on the inner side of the knee and resists sideways opening.",
        "lcl": "Not quite. The LCL is on the outer side of the knee and also resists sideways opening.",
        "patellar": "Not quite. The patellar tendon joins the kneecap to the tibia and is not inside the joint."
      },
      success: "The ACL is the inside ligament that stops the tibia sliding forward. Tears show as a bright gap on fluid-sensitive MRI."
    },
    references: [
      { label: "ACL tear, T1-weighted MRI (Hellerhoff, Wikimedia Commons, CC BY-SA 3.0).", url: "https://commons.wikimedia.org/wiki/File:MRT_VKB-Riss_T1.jpg" },
      { label: "ACL tear, proton density MRI (Hellerhoff, Wikimedia Commons, CC BY-SA 3.0).", url: "https://commons.wikimedia.org/wiki/File:MRT_VKB-Riss_PDW.jpg" },
      { label: "Discoid meniscus, coronal PD MRI (Hellerhoff, Wikimedia Commons, CC BY-SA 3.0).", url: "https://commons.wikimedia.org/wiki/File:Scheibenmeniskus_MRT_PDW_cor.jpg" }
    ],
    next: "fracture_xray_ct"
  },
  {
    id: "fracture_xray_ct",
    order: 16,
    title: "When X-ray is not enough: CT in fractures",
    shortTitle: "X-ray vs CT",
    level: "Beginner",
    minutes: 5,
    objective:
      "Explain what CT adds to an X-ray for a tibial plateau or hip fracture, and what a 3D CT reconstruction is.",
    explanation: [
      "An X-ray projects the whole body part onto one flat image. It is fast and good at showing a fracture line, but the bones overlap. A fracture can be hidden, and the shape of a joint surface is hard to judge.",
      "CT takes X-rays from many angles and reconstructs cross-sections. For a tibial plateau fracture, CT shows how far the joint surface is pushed down (depressed) and how many pieces there are. Surgeons use this to plan how to lift the surface back into place.",
      "A 3D CT view is a surface picture computed from the CT slices. It helps you see the whole plateau at once, but it is not a different scan, and it is not a photograph of the bone. A CT still cannot show ligament tears; that needs MRI."
    ],
    activityTitle: "Compare an X-ray and a CT of the same tibial plateau fracture",
    activitySteps: [
      "Open Compare and choose Tibial plateau X-ray vs CT. The two images come from the same case as described by the source.",
      "On the X-ray, find the break in the top of the tibia. On the CT 3D view, find the dent where the joint surface is pushed down.",
      "Open the Tibial plateau case on the Cases page and read the findings.",
      "Then open the hip fracture case and compare the X-ray with the coronal CT. Remember that those two images come from different patients."
    ],
    quiz: {
      question: "What does CT add to the X-ray in a tibial plateau fracture?",
      options: [
        { id: "depression", label: "It shows the joint surface in cross-section and in 3D, so the depression and fragments are clearer." },
        { id: "ligaments", label: "It shows whether the ACL and menisci are torn." },
        { id: "treatment", label: "It replaces the need for treatment planning." },
        { id: "nothing", label: "Nothing: a single X-ray is always enough." }
      ],
      correct: "depression",
      feedback: {
        "depression": "Yes. CT shows the joint surface without overlap and helps measure the depression, which guides surgery.",
        "ligaments": "Not quite. Ligaments and menisci are soft tissue and need MRI.",
        "treatment": "Not quite. CT helps plan treatment, but it does not replace the examination, the patient's symptoms or the surgeon's judgement.",
        "nothing": "Not quite. X-rays overlap bones, so a depressed plateau fracture can be underestimated."
      },
      success: "CT shows the joint surface and fracture fragments in cross-section and 3D. A 3D view is built from CT slices."
    },
    references: [
      { label: "Tibial plateau fracture X-ray and CT 3D reconstruction (LottieLattes, Wikimedia Commons, CC BY-SA 4.0).", url: "https://commons.wikimedia.org/wiki/File:Lateral_Tibial_Plateau_fracture_XRay_with_Depression.jpg" },
      { label: "Coronal CT of a hip fracture (Mikael Häggström, M.D., Wikimedia Commons, CC0 1.0).", url: "https://commons.wikimedia.org/wiki/File:CT_of_mildly_compressed_hip_fracture,_annotated.png" }
    ],
    next: "volumetric_planes"
  },
  {
    id: "volumetric_planes",
    order: 17,
    title: "Real volumes: axial, coronal and sagittal planes",
    shortTitle: "Real CT volume",
    level: "Intermediate",
    minutes: 6,
    objective:
      "Explain how one real CT volume gives three planes, why the crosshair keeps them in the same place, and what window width and level do to Hounsfield units.",
    explanation: [
      "A CT scanner measures X-ray attenuation in every point of a volume and stores the values in a 3D grid of voxels. In a CT volume, each voxel carries a Hounsfield unit (HU): air is about -1000 HU, water is 0 HU and dense bone is above +400 HU.",
      "A single volume can be cut in any plane. The axial plane is horizontal (a cross-section from below), the coronal plane is vertical from front to back, and the sagittal plane is vertical from side to side. Each plane shows the same voxels from a different direction and at true scale, because the slice position uses the real voxel spacing in millimetres.",
      "The crosshair is one point in the volume. Click a structure on one plane, and the other two planes jump to the same point. Window width sets the range of HU shown from black to white, and window level sets the middle of that range. A lung window shows lung detail; a bone window shows bone detail; soft tissue needs a narrow window."
    ],
    activityTitle: "Drive the three-plane CT viewer",
    activitySteps: [
      "Open Explore, choose Abdomen and pelvis and open Torso CT. All three planes open together.",
      "Click the liver on the axial plane. Watch the crosshair jump to the same point in the coronal and sagittal planes.",
      "Choose 'Liver' in the labelled structures list to lock it and dim the other labels.",
      "Switch the window preset from Soft tissue to Lung and then to Bone. Watch which structures become visible.",
      "Open the 3D surfaces tab and drag to rotate the models, then select one structure to highlight it."
    ],
    quiz: {
      question: "You click the liver on the axial plane of the CT volume. What happens to the coronal and sagittal planes?",
      options: [
        { id: "same-point", label: "They move to slices that contain the same point, so all three planes share one crosshair." },
        { id: "reload", label: "They load a different scan from the internet." },
        { id: "nothing", label: "They stay exactly where they were and ignore the click." },
        { id: "xray", label: "They are replaced by a chest X-ray." }
      ],
      correct: "same-point",
      feedback: {
        "same-point": "Yes. All three planes come from one volume. The click sets one (x, y, z) voxel position, and every plane shows the slice that contains that voxel, so the crosshair stays in sync.",
        "reload": "Not quite. All three planes are rendered from the same volume that is already loaded in your browser.",
        "nothing": "Not quite. The click moves the shared crosshair, so the other two planes change their slice.",
        "xray": "Not quite. X-rays are 2D projection images and are never mixed into the CT volume."
      },
      success: "The three planes are reformats of one real volume. The crosshair keeps them on the same voxel, and the spacing is measured in millimetres."
    },
    references: [
      { label: "Wasserthal J, Breit HC, Meyer MT, et al. TotalSegmentator: Robust Segmentation of 104 Anatomic Structures in CT Images. Radiology: Artificial Intelligence. 2023. doi:10.1148/ryai.230024.", url: "https://doi.org/10.1148/ryai.230024" },
      { label: "TotalSegmentator CT-Lite, case s0147 (Hugging Face, CC BY 4.0).", url: "https://huggingface.co/datasets/YongchengYAO/TotalSegmentator-CT-Lite" }
    ],
    next: "normal_abnormal"
  },
  {
    id: "normal_abnormal",
    order: 18,
    title: "Normal variant or disease?",
    shortTitle: "Normal vs abnormal",
    level: "Intermediate",
    minutes: 5,
    objective:
      "Give three examples of normal variants that can look like disease on imaging, and explain why the source description and the clinical picture both matter.",
    explanation: [
      "Not everything unusual on an image is disease. A nutrient canal is a channel for a blood vessel and looks like a thin dark line in a bone, often in a finger phalanx or the tibia. A prominent deltoid tuberosity is a normal bump where the deltoid muscle attaches to the humerus. An anterior sublabral recess and a Buford complex are normal variants of the shoulder labrum.",
      "Injury and disease also have typical appearances. Osteoarthritis narrows the joint space, adds bone spurs (osteophytes) and makes the bone under the cartilage denser. Fractures show as a break or step in the bone outline. Dislocation puts the joint surfaces out of line.",
      "One view is rarely enough. A normal variant on one image can be recognised only when you know the anatomy and check other views. This is why every case here names its source, and why a clinician combines the image with the history and the examination."
    ],
    activityTitle: "Spot the normal variants and separate them from the cases",
    activitySteps: [
      "Open Explore, choose Fingers and look at the fifth finger X-ray. Find the thin dark nutrient canal in the proximal phalanx.",
      "Choose Upper arm and Shoulder to see a prominent deltoid tuberosity, a normal variant on the humerus.",
      "Open Compare and choose Normal vs osteoarthritis of the knee. Name two signs that make the right image abnormal.",
      "Open the Cases page and pick one case. Read the source description and say what makes it abnormal rather than a variant."
    ],
    quiz: {
      question: "A thin dark line is seen in the proximal phalanx of a healthy adult's finger on X-ray, with no pain or injury. What is the most likely explanation?",
      options: [
        { id: "canal", label: "A nutrient canal, a normal variant." },
        { id: "fracture", label: "A fracture that always needs surgery." },
        { id: "tumour", label: "A bone tumour." },
        { id: "infection", label: "Bone infection." }
      ],
      correct: "canal",
      feedback: {
        "canal": "Yes. A nutrient canal is a normal channel for a blood vessel. It is a classic normal variant in finger and toe phalanges and in the tibia.",
        "fracture": "Not quite. A nutrient canal has smooth, thin margins and follows a typical line. With no injury or pain, a fracture is unlikely.",
        "tumour": "Not quite. There is no destructive mass or new bone formation described.",
        "infection": "Not quite. Infection would usually bring pain, swelling and other X-ray signs."
      },
      success: "Nutrient canals, prominent deltoid tuberosities, sublabral recesses and Buford complexes are normal variants, not disease."
    },
    references: [
      { label: "Fifth-finger radiograph showing a normal nutrient canal (Hellerhoff, Wikimedia Commons, CC BY-SA 4.0).", url: "https://commons.wikimedia.org/wiki/File:Nutritialkanal_Grundphalanx_D5_33M_-_CR_-_001.jpg" },
      { label: "Knee osteoarthritis X-ray (James Heilman, MD, Wikimedia Commons, CC BY-SA 4.0).", url: "https://commons.wikimedia.org/wiki/File:Osteoarthritis_on_X-ray.jpg" }
    ],
    next: "mri_basics"
  }
];

export const LESSON_CONTENT: Record<CatalogLessonId, LessonContent> = LESSON_CATALOG.reduce(
  (acc, lesson) => {
    acc[lesson.id] = lesson;
    return acc;
  },
  {} as Record<CatalogLessonId, LessonContent>,
);
