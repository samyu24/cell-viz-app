import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface YoloAnalysisResult {
    success: boolean;

    counts: {
        liveCells: number;
        deadCells: number;
        totalCells: number;
    };

    viabilityPercent: number;
    cytotoxicityPercent: number;

    detections: Array<{
        classId: number;
        className: string;
        confidence: number;
        box: {
            x1: number;
            y1: number;
            x2: number;
            y2: number;
        };
    }>;
}

export async function analyzeWithYolo(
    imagePath: string
): Promise<YoloAnalysisResult> {

    const projectRoot = process.cwd();

    const pythonPath = path.join(
        projectRoot,
        '.venv',
        'Scripts',
        'python.exe'
    );

    const scriptPath = path.join(
        projectRoot,
        'scripts',
        'yolo_detect.py'
    );

    console.log('[YOLO] Python:', pythonPath);
    console.log('[YOLO] Script:', scriptPath);
    console.log('[YOLO] Image:', imagePath);

    const { stdout, stderr } = await execFileAsync(
        pythonPath,
        [scriptPath, imagePath],
        {
            cwd: projectRoot,
            maxBuffer: 20 * 1024 * 1024,
        }
    );

    if (stderr) {
        console.log('[YOLO STDERR]', stderr);
    }

    const output = stdout.trim();

    if (!output) {
        throw new Error('YOLO returned no output');
    }

    // The Python script prints JSON.
    // Take the final non-empty line as the JSON response.
    const lines = output
        .split(/\r?\n/)
        .filter(line => line.trim());

    const jsonLine = lines[lines.length - 1];

    return JSON.parse(jsonLine) as YoloAnalysisResult;
}