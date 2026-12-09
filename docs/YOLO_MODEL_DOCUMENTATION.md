# Fluorescence Live/Dead YOLO Model & Dataset Documentation

This document records the verifiable provenance, model architecture, class mapping, training configuration, and runtime integration details for the CellViz Pro fluorescence microscopy module based strictly on existing repository artifacts (`models/best.pt`, `scripts/yolo_detect.py`, `src/server/yoloEngine.ts`, `src/server/fluorescenceEngine.ts`, and `server.ts`).

Any attribute that cannot be verified from existing files or training logs is explicitly labeled **`NOT DOCUMENTED`**.

---

## 1. Dataset Information

| Field | Value / Status |
| :--- | :--- |
| **Dataset Name** | **NOT DOCUMENTED** |
| **Dataset Source / Origin** | **NOT DOCUMENTED** (Checkpoint metadata records Colab training path `/content/cellviz_yolo/data.yaml`, without external dataset URL or citation) |
| **Dataset Description** | Fluorescence microscopy cell imaging dataset annotated into two viability classes (`live` and `dead`). Total image count, microscope magnification, and biological staining protocol details beyond RGB channel assumptions are **NOT DOCUMENTED**. |
| **Class Definitions** | - **Class `0` (`live`)**: Viable cells (corresponds to Calcein-AM positive / intact-membrane fluorescence signal in CellViz Pro)<br>- **Class `1` (`dead`)**: Dead or membrane-compromised cells (corresponds to Propidium Iodide [PI] positive signal) |
| **Annotation Format** | Ultralytics YOLO detection format (`task: detect`, paired with `data.yaml`; standard YOLO normalized `[class_id x_center y_center width height]` bounding boxes inferred from Ultralytics `DetectionModel` / `data.yaml`) |
| **Total Images** | **NOT DOCUMENTED** |
| **Training / Validation / Testing Split** | **NOT DOCUMENTED** (External `/content/cellviz_yolo/data.yaml` and dataset folders are not present in this repository) |

---

## 2. YOLO Model Architecture & Training Configuration

Verified directly from the serialized PyTorch/Ultralytics checkpoint header in `models/best.pt`:

| Parameter | Verified Value |
| :--- | :--- |
| **Model Weights Path** | `models/best.pt` |
| **YOLO Architecture / Version** | **YOLOv11n** (`yaml_file: yolo11n.yaml`, pretrained base `yolo11n.pt`, `Ultralytics.nn.tasks.DetectionModel`) |
| **Framework Version** | Ultralytics `8.4.117` (AGPL-3.0) |
| **Training Timestamp** | `2026-08-11T14:24:00.010879+00:00` |
| **Training Run Directory** | `/content/cellviz_training/cellviz_live_dead` |
| **Data Config Used** | `/content/cellviz_yolo/data.yaml` (`nc: 2`, `ch: 3`) |
| **Task / Mode** | `task: detect`, `mode: train` |
| **Training Epochs** | `50` |
| **Batch Size** | `16` |
| **Optimizer** | `auto` |
| **Input Image Size (`imgsz`)** | **NOT DOCUMENTED** (binary integer bytes corrupted in `models/best.pt`) |
| **Early Stopping Patience** | **NOT DOCUMENTED** (binary integer byte corrupted in `models/best.pt`) |
| **Augmentations / Learning Rate Schedule** | Key names present in `train_args` (`hsv_h`, `hsv_s`, `hsv_v`, `fliplr`, `mosaic`, `erasing`, `lr0`, `lrf`); exact numeric values **NOT DOCUMENTED** due to UTF-8 replacement corruption of binary pickle floats |
| **Inference Thresholds (`scripts/yolo_detect.py`)** | `DEFAULT_CONFIDENCE = 0.25` (`CELLVIZ_CONF`), `DEFAULT_IOU = 0.45` (`CELLVIZ_IOU`) |

---

## 3. Model Evaluation Metrics

| Metric | Status / Value |
| :--- | :--- |
| **Precision (`metrics/precision(B)`)** | **NOT DOCUMENTED** |
| **Recall (`metrics/recall(B)`)** | **NOT DOCUMENTED** |
| **mAP@0.50 (`metrics/mAP50(B)`)** | **NOT DOCUMENTED** |
| **mAP@0.50–0.95 (`metrics/mAP50-95(B)`)** | **NOT DOCUMENTED** |
| **Validation Losses (`val/box_loss`, `val/cls_loss`, `val/dfl_loss`)** | **NOT DOCUMENTED** |

> **Important Note on Checkpoint Integrity**: Inspection of `models/best.pt` shows that high-byte binary sequences (> `0x7F`) in the pickle/zip payload contain UTF-8 replacement sequences (`EF BF BD`), causing `YOLO('models/best.pt')` (`zipfile` central-directory validation) to fail at runtime and making embedded floating-point `train_metrics` arrays unreadable. Neither `results.csv` nor `args.yaml` is stored in the repository.

---

## 4. Runtime Inference & Transparent Fallback Behavior

1. **Authoritative YOLO Path (`scripts/yolo_detect.py`)**:
   - Invoked by `POST /api/fluorescence/analyze` when both `scripts/yolo_detect.py` and `models/best.pt` exist.
   - Maps Class `0` detections to `liveCells` and Class `1` detections to `deadCells`, computes `viabilityPercent = (liveCells / (liveCells + deadCells)) * 100`, returns bounding boxes and `confidenceStats` (`average`, `minimum`, `maximum`), and marks `analysisMethod: "yolo"`.
2. **Fallback Channel-Analysis Path (`src/server/fluorescenceEngine.ts`)**:
   - Triggered ONLY when YOLO inference fails or the checkpoint cannot be loaded.
   - Performs Otsu/background-noise-adjusted Green (Calcein-AM) vs. Red (PI) channel intensity peak counting within the circular ROI.
   - Explicitly records `analysisMethod: "channel_fallback"`, sets `detections: []` and `confidenceStats: null`, attaches a visible warning banner, and records the fallback method in both PostgreSQL (`analyses.data_json`) and exported PDF/web reports so heuristic channel counts are never misrepresented as YOLO detections.
