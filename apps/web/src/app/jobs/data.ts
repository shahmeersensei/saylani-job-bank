export interface JobSummary {
  id: string;
  title: string;
  companyName: string;
  location: string;
  cityCode: string | null;
  categoryCode: string;
  categoryLabel: string;
  description: string;
  jobType: string;
  jobTypeLabel: string;
  salaryMin: number | null;
  salaryMax: number | null;
  status: 'OPEN' | 'PAUSED';
  publishedAt: string | null;
  closesAt: string | null;
}
