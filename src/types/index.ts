export type Role = 'admin' | 'researcher' | 'viewer';

export interface User {
  id: string;
  email: string;
  role: Role;
  name?: string;
  created_at: string;
}

export type ExperimentType = 'mtt' | 'fluorescence';
export type ExperimentStatus = 'Draft' | 'In Progress' | 'Completed' | 'Archived';

export interface Experiment {
  id: string;
  owner_id: string;
  owner_email?: string;
  title: string;
  description?: string;
  cell_line?: string;
  compound?: string;
  principal_investigator?: string;
  status?: ExperimentStatus;
  num_concentrations?: number;
  num_replicates?: number;
  concentration_unit?: string;
  incubation_time?: string;
  plate_format?: 96 | 384;
  num_images?: number;
  avg_viability?: number;
  ic50?: number | null;
  type: ExperimentType;
  created_at: string;
  updated_at: string;
  collaborators_count?: number;
}

export interface WellData {
  id?: string;
  analysis_id?: string;
  row: number; // 0-7 for 96-well (A-H), 0-15 for 384-well (A-P)
  col: number; // 0-11 for 96-well (1-12), 0-23 for 384-well (1-24)
  rowLabel: string; // 'A', 'B'...
  colLabel: string; // '1', '2'...
  wellName: string; // 'A1', 'B2'...
  type: 'blank' | 'control' | 'treatment' | 'empty';
  concentration?: number;
  unit?: string;
  rawAbsorbance: number; // Raw OD at 570nm
  correctedAbsorbance?: number; // Raw OD - Blank OD (subtracted once)
  viabilityPercent?: number; // % relative to corrected control
  cytotoxicityPercent?: number; // 100 - viabilityPercent
  isFlagged?: boolean;
  flagReason?: string;
  notes?: string;
}

export interface IC50Result {
  ic50: number | null;
  ec50?: number | null;
  hillSlope: number | null; // Hill slope parameter
  top: number | null; // Upper asymptote
  bottom: number | null; // Lower asymptote
  r2: number; // Coefficient of determination
  ci95Low: number | null;
  ci95High: number | null;
  unit?: string;
  calculable?: boolean;
  status?: 'reliable' | 'questionable' | 'unreliable';
  message?: string;
  warnings?: string[];
}

export interface GroupStats {
  groupName: string;
  concentration: number;
  unit?: string;
  meanViability: number;
  meanCytotoxicity?: number;
  sd: number;
  sem: number;
  n: number;
  pValueVsControl?: number;
  significance?: 'ns' | '*' | '**' | '***' | '****';
  meanRawOD?: number;
  meanOD?: number; // Blank-corrected Mean OD
  sdOD?: number;
  semOD?: number;
  sdViability?: number;
  semViability?: number;
}

export interface StatisticalResult {
  zFactor: number; // Z' prime factor
  zFactorQuality: 'Excellent (0.5-1.0)' | 'Marginal (0-0.5)' | 'Poor (<0)';
  tTestVsControl: { [concentration: number]: { tStat: number; pValue: number } };
  anova: {
    fStat: number;
    pValue: number;
    significant: boolean;
  };
  outliersCount: number;
  groupStats: GroupStats[];
}

export interface MttAnalysisData {
  plateFormat: 96 | 384;
  concentrationUnit?: string;
  blankAbsorbanceMean: number;
  controlRawAbsorbanceMean?: number;
  controlAbsorbanceMean: number;
  wells: WellData[];
  ic50Result?: IC50Result;
  stats?: StatisticalResult;
  templateName?: string;
  notes?: string;
  validationError?: string;
  dataWarnings?: string[];
  isNonMonotonic?: boolean;
  nonMonotonicMessage?: string;
}

export interface FluorescenceChannel {
  channel: 'dapi' | 'calcein' | 'pi';
  name: string; // 'DAPI (Nuclei)', 'Calcein-AM (Live)', 'Propidium Iodide (Dead)'
  color: string; // Hex color for display
  intensityMean: number;
  threshold: number; // Threshold level 0-255
}

export interface CellCountResult {
  totalCells: number;
  liveCells: number;
  deadCells: number;
  viabilityPercent: number;
  cytotoxicityPercent?: number;
  avgLiveIntensity: number;
  avgDeadIntensity: number;
  liveCellDensityPerMm2: number;
}

export interface AlignmentRoi {
  centerX: number;
  centerY: number;
  radius: number;
}

export type FluorescenceAnalysisMethod = 'yolo' | 'channel_fallback';

export interface YoloConfidenceStats {
  average: number;
  minimum: number;
  maximum: number;
}

export interface FluorescenceImageData {
  imageId: string;
  filename: string;
  imageUrl: string;
  channels: FluorescenceChannel[];
  counts: CellCountResult;
  roi?: AlignmentRoi;
  backgroundSubtracted: boolean;
  processedAt: string;
  analysisMethod?: FluorescenceAnalysisMethod;
  analysisMethodLabel?: string;
  fallbackWarning?: string;
  confidenceStats?: YoloConfidenceStats | null;
  detectionsCount?: number;
  modelInfo?: {
    type: string;
    modelPath: string;
    classes?: Record<string, string>;
    confidenceThreshold?: number;
    iouThreshold?: number;
  };
}

export interface FluorescenceAnalysisData {
  images: FluorescenceImageData[];
  summary: {
    totalImages: number;
    avgViabilityPercent: number;
    totalLiveCells: number;
    totalDeadCells: number;
    analysisMethod?: 'yolo' | 'channel_fallback' | 'mixed';
    yoloImagesCount?: number;
    fallbackImagesCount?: number;
  };
  notes?: string;
}

export interface Analysis {
  id: string;
  experiment_id: string;
  owner_id: string;
  version: number;
  data_json: MttAnalysisData | FluorescenceAnalysisData;
  viability?: number;
  ic50?: number | null;
  status: 'draft' | 'completed' | 'archived';
  created_at: string;
}

export interface Collaborator {
  experiment_id: string;
  user_id: string;
  user_email?: string;
  permission: 'view' | 'edit';
}

export interface AuditLogEntry {
  id: string;
  user_id: string;
  user_email?: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'EXPORT' | 'SHARE';
  entity: 'EXPERIMENT' | 'ANALYSIS' | 'COLLABORATOR' | 'USER';
  entity_id: string;
  details?: string;
  timestamp: string;
}

export interface Comment {
  id: string;
  experiment_id: string;
  user_id: string;
  user_email: string;
  content: string;
  created_at: string;
}

export interface PlateTemplate {
  id: string;
  name: string;
  description: string;
  plateFormat: 96 | 384;
  layout: {
    row: number;
    col: number;
    type: 'blank' | 'control' | 'treatment' | 'empty';
    concentration?: number;
  }[];
}
