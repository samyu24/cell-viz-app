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
  num_images?: number;
  avg_viability?: number;
  ic50?: number;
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
  concentration?: number; // Concentration in uM / ug/mL
  unit?: string;
  rawAbsorbance: number; // Raw OD at 570nm
  correctedAbsorbance?: number;
  viabilityPercent?: number; // % relative to control
  isFlagged?: boolean;
  flagReason?: string;
  notes?: string;
}

export interface IC50Result {
  ic50: number; // uM or uM equivalents
  ec50?: number;
  hillSlope: number; // B parameter
  top: number; // D parameter
  bottom: number; // A parameter
  r2: number; // Coefficient of determination
  ci95Low: number;
  ci95High: number;
}

export interface GroupStats {
  groupName: string;
  concentration: number;
  meanViability: number;
  sd: number;
  sem: number;
  n: number;
  pValueVsControl?: number;
  significance?: 'ns' | '*' | '**' | '***' | '****';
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
  blankAbsorbanceMean: number;
  controlAbsorbanceMean: number;
  wells: WellData[];
  ic50Result?: IC50Result;
  stats?: StatisticalResult;
  templateName?: string;
  notes?: string;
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
  avgLiveIntensity: number;
  avgDeadIntensity: number;
  liveCellDensityPerMm2: number;
}

export interface AlignmentRoi {
  centerX: number;
  centerY: number;
  radius: number;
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
}

export interface FluorescenceAnalysisData {
  images: FluorescenceImageData[];
  summary: {
    totalImages: number;
    avgViabilityPercent: number;
    totalLiveCells: number;
    totalDeadCells: number;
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
  ic50?: number;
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
