import sys
import json
import os
from ultralytics import YOLO


# ============================================================
# CONFIGURATION
# ============================================================

DEFAULT_CONFIDENCE = 0.25
DEFAULT_IOU = 0.45


# ============================================================
# MAIN
# ============================================================

def main():

    # --------------------------------------------------------
    # CHECK IMAGE ARGUMENT
    # --------------------------------------------------------

    if len(sys.argv) < 2:

        print(json.dumps({
            "success": False,
            "error": "Image path is required"
        }))

        sys.exit(1)

    image_path = sys.argv[1]

    if not os.path.isfile(image_path):

        print(json.dumps({
            "success": False,
            "error": f"Image does not exist: {image_path}"
        }))

        sys.exit(1)

    # --------------------------------------------------------
    # MODEL PATH
    # --------------------------------------------------------

    # server.ts passes CELLVIZ_MODEL_PATH.
    # Use it when available.

    model_path = os.environ.get(
        "CELLVIZ_MODEL_PATH",
        os.path.join(
            os.getcwd(),
            "models",
            "best.pt"
        )
    )

    if not os.path.isfile(model_path):

        print(json.dumps({
            "success": False,
            "error": f"YOLO model not found: {model_path}"
        }))

        sys.exit(1)

    # --------------------------------------------------------
    # LOAD MODEL
    # --------------------------------------------------------

    try:

        model = YOLO(model_path)

    except Exception as e:

        print(json.dumps({
            "success": False,
            "error": f"Failed to load YOLO model: {str(e)}"
        }))

        sys.exit(1)

    # --------------------------------------------------------
    # CONFIDENCE / IOU
    # --------------------------------------------------------

    confidence_threshold = float(
        os.environ.get(
            "CELLVIZ_CONF",
            DEFAULT_CONFIDENCE
        )
    )

    iou_threshold = float(
        os.environ.get(
            "CELLVIZ_IOU",
            DEFAULT_IOU
        )
    )

    # Keep values safe.

    confidence_threshold = max(
        0.01,
        min(confidence_threshold, 0.99)
    )

    iou_threshold = max(
        0.01,
        min(iou_threshold, 0.99)
    )

    # --------------------------------------------------------
    # RUN YOLO
    # --------------------------------------------------------

    try:

        results = model(
            image_path,
            conf=confidence_threshold,
            iou=iou_threshold,
            verbose=False
        )

    except Exception as e:

        print(json.dumps({
            "success": False,
            "error": f"YOLO inference failed: {str(e)}"
        }))

        sys.exit(1)

    # --------------------------------------------------------
    # COUNTERS
    # --------------------------------------------------------

    live_count = 0
    dead_count = 0

    detections = []

    confidences = []

    # --------------------------------------------------------
    # PROCESS RESULTS
    # --------------------------------------------------------

    for result in results:

        # ----------------------------------------------------
        # IMAGE SIZE
        # ----------------------------------------------------

        image_height = None
        image_width = None

        if result.orig_shape is not None:

            try:

                image_height = int(
                    result.orig_shape[0]
                )

                image_width = int(
                    result.orig_shape[1]
                )

            except Exception:
                pass

        # ----------------------------------------------------
        # CHECK BOXES
        # ----------------------------------------------------

        if result.boxes is None:
            continue

        # ----------------------------------------------------
        # LOOP THROUGH DETECTIONS
        # ----------------------------------------------------

        for box in result.boxes:

            try:

                class_id = int(
                    box.cls[0]
                )

                confidence = float(
                    box.conf[0]
                )

                xyxy = (
                    box.xyxy[0]
                    .tolist()
                )

            except Exception:

                continue

            # ------------------------------------------------
            # CLASS MAPPING
            # ------------------------------------------------

            if class_id == 0:

                live_count += 1
                class_name = "live"

            elif class_id == 1:

                dead_count += 1
                class_name = "dead"

            else:

                # Ignore unknown classes.
                continue

            # ------------------------------------------------
            # CONFIDENCE
            # ------------------------------------------------

            confidences.append(
                confidence
            )

            # ------------------------------------------------
            # BOUNDING BOX
            # ------------------------------------------------

            detections.append({

                "classId": class_id,

                "className": class_name,

                "confidence": round(
                    confidence,
                    4
                ),

                "box": {

                    "x1": round(
                        float(xyxy[0]),
                        2
                    ),

                    "y1": round(
                        float(xyxy[1]),
                        2
                    ),

                    "x2": round(
                        float(xyxy[2]),
                        2
                    ),

                    "y2": round(
                        float(xyxy[3]),
                        2
                    )
                }
            })

    # --------------------------------------------------------
    # TOTAL CELLS
    # --------------------------------------------------------

    total_cells = (
        live_count +
        dead_count
    )

    # --------------------------------------------------------
    # VIABILITY
    # --------------------------------------------------------

    if total_cells > 0:

        viability = (
            live_count /
            total_cells
        ) * 100

        cytotoxicity = (
            dead_count /
            total_cells
        ) * 100

    else:

        viability = 0
        cytotoxicity = 0

    # --------------------------------------------------------
    # CONFIDENCE STATISTICS
    # --------------------------------------------------------

    if confidences:

        average_confidence = (
            sum(confidences) /
            len(confidences)
        )

        minimum_confidence = min(
            confidences
        )

        maximum_confidence = max(
            confidences
        )

    else:

        average_confidence = 0
        minimum_confidence = 0
        maximum_confidence = 0

    # --------------------------------------------------------
    # BUILD RESPONSE
    # --------------------------------------------------------

    output = {

        "success": True,

        "counts": {

            "liveCells":
                live_count,

            "deadCells":
                dead_count,

            "totalCells":
                total_cells
        },

        "viabilityPercent": round(
            viability,
            2
        ),

        "cytotoxicityPercent": round(
            cytotoxicity,
            2
        ),

        "detections":
            detections,

        "image": {

            "width":
                image_width,

            "height":
                image_height
        },

        "model": {

            "path":
                model_path,

            "classes": {

                "0": "live",
                "1": "dead"
            },

            "confidenceThreshold":
                confidence_threshold,

            "iouThreshold":
                iou_threshold
        },

        "confidenceStats": {

            "average":
                round(
                    average_confidence,
                    4
                ),

            "minimum":
                round(
                    minimum_confidence,
                    4
                ),

            "maximum":
                round(
                    maximum_confidence,
                    4
                )
        }
    }

    # --------------------------------------------------------
    # OUTPUT ONLY JSON
    # --------------------------------------------------------

    print(
        json.dumps(
            output,
            separators=(
                ",",
                ":"
            )
        )
    )


# ============================================================
# ENTRY POINT
# ============================================================

if __name__ == "__main__":
    main()