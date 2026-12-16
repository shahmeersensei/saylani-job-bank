'use client';

import {
  GENDER_PREFERENCES,
  GENDER_PREFERENCE_LABELS,
  JOB_POSTING_SHIFT_TYPES,
  JOB_TYPES,
  JOB_TYPE_LABELS,
  SHIFT_TYPE_LABELS,
  type GenderPreference,
  type JobType,
  type ShiftType,
} from '@jobbank/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, Select, Textarea } from '@/components/atoms';
import { FormField, toast } from '@/components/molecules';
import type { JobView } from '@/domains/job';
import { ApiClientError, apiFetch, friendlyApiError } from '@/lib/api/client';

export type JobFormCompany = { id: string; name: string };
export type EditableJob = Pick<
  JobView,
  | 'id'
  | 'title'
  | 'categoryCode'
  | 'description'
  | 'jobType'
  | 'shift'
  | 'shiftHours'
  | 'genderPreference'
  | 'vacancies'
  | 'salaryMin'
  | 'salaryMax'
  | 'locations'
>;

type Props = {
  categories: { code: string; label: string }[];
  companyId?: string;
  companies?: JobFormCompany[];
  job?: EditableJob | null;
  onSaved?: (job: JobView) => void;
  onCancel?: () => void;
  redirectTo?: string;
};

type FormValues = {
  title: string;
  categoryCode: string;
  description: string;
  jobType: JobType;
  shift: ShiftType;
  shiftHours: string;
  genderPreference: GenderPreference;
  vacancies: string;
  salaryMin: string;
  salaryMax: string;
  locationAddress: string;
  locationCity: string;
};

const EMPTY: FormValues = {
  title: '',
  categoryCode: '',
  description: '',
  jobType: 'FULL_TIME',
  // Rotation stays the default, but all four shifts are selectable (reverted 2026-12-01).
  shift: 'ROTATING',
  shiftHours: '',
  genderPreference: 'ANY',
  vacancies: '1',
  salaryMin: '',
  salaryMax: '',
  locationAddress: '',
  locationCity: '',
};

export function StaffJobForm({
  categories,
  companyId,
  companies = [],
  job,
  onSaved,
  onCancel,
  redirectTo = '/branch-admin/jobs',
}: Props) {
  const router = useRouter();
  const idempotencyKeys = useRef(new Map<string, string>());
  const [selectedCompanyId, setSelectedCompanyId] = useState(
    companyId ?? (companies.length === 1 ? companies[0]!.id : ''),
  );
  const [form, setForm] = useState<FormValues>(
    job
      ? {
          title: job.title,
          categoryCode: job.categoryCode,
          description: job.description,
          jobType: job.jobType,
          shift: job.shift,
          shiftHours: job.shiftHours == null ? '' : String(job.shiftHours),
          genderPreference: job.genderPreference,
          vacancies: String(job.vacancies),
          salaryMin: job.salaryMin == null ? '' : String(job.salaryMin),
          salaryMax: job.salaryMax == null ? '' : String(job.salaryMax),
          locationAddress: job.locations[0]?.addressLine ?? '',
          locationCity: job.locations[0]?.cityCode ?? '',
        }
      : EMPTY,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 2026-12-10: canonical city codes from master data — the city is
  // picked from this select, never typed freehand (typing "Rahim Yar
  // Khan" used to save RAHIM YAR KHAN instead of the seeded
  // RAHIM_YAR_KHAN, and the job vanished from the exact city filter).
  // Not fetched while editing: the edit path never submits a location,
  // so the options would be dead data.
  const [cities, setCities] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    if (job) return;
    let cancelled = false;
    apiFetch<{ code: string; label: string }[]>('/api/v1/master-data?type=CITY')
      .then((res) => {
        if (!cancelled) setCities(res.data.map((c) => ({ value: c.code, label: c.label })));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [job]);

  const categoryOptions = categories.map((item) => ({
    value: item.code,
    label: item.label,
  }));
  const shiftOptions = [
    ...(job && !JOB_POSTING_SHIFT_TYPES.some((shift) => shift === job.shift)
      ? [{ value: job.shift, label: SHIFT_TYPE_LABELS[job.shift] }]
      : []),
    ...JOB_POSTING_SHIFT_TYPES.map((value) => ({
      value,
      label: SHIFT_TYPE_LABELS[value],
    })),
  ];
  // BA-15: "Rotating" is a shift, not a job type — it leaked into the type
  // list via the shared JOB_TYPES enum. Keep it out of the picker; a legacy
  // job whose type IS ROTATING keeps its value visible while editing.
  const nonRotatingTypes = JOB_TYPES.filter((value) => value !== 'ROTATING') as JobType[];
  const jobTypeOptions = [
    ...(job && !nonRotatingTypes.includes(job.jobType)
      ? [{ value: job.jobType, label: JOB_TYPE_LABELS[job.jobType] ?? job.jobType }]
      : []),
    ...nonRotatingTypes.map((value) => ({
      value,
      label: JOB_TYPE_LABELS[value],
    })),
  ];
  const companyOptions = companies.map((item) => ({
    value: item.id,
    label: item.name,
  }));
  // A job saved before the city select (or with a code the seed no
  // longer lists) keeps its stored code visible while editing.
  const cityOptions =
    form.locationCity && !cities.some((c) => c.value === form.locationCity)
      ? [{ value: form.locationCity, label: form.locationCity }, ...cities]
      : cities;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);

    const body = {
      title: form.title.trim(),
      categoryCode: form.categoryCode,
      description: form.description.trim(),
      jobType: form.jobType,
      shift: form.shift,
      shiftHours: form.shiftHours ? Number(form.shiftHours) : undefined,
      genderPreference: form.genderPreference,
      vacancies: Number(form.vacancies),
      salaryMin: form.salaryMin ? Number(form.salaryMin) : undefined,
      salaryMax: form.salaryMax ? Number(form.salaryMax) : undefined,
    };
    // 2026-12-09: the pin is optional — the typed address + city is the
    // location. Geocode only adds the pin when the address is found; when
    // it is not found (or the geocode call fails) the address still goes
    // through instead of the location being silently dropped.
    // 2026-12-10: form.locationCity is the canonical code from the city
    // select (the geocode query uses the city label instead).
    let location:
      | {
          addressLine: string;
          cityCode: string;
          location?: { lat: number; lng: number };
        }
      | undefined;
    if (!job && form.locationAddress.trim() && form.locationCity.trim()) {
      const cityLabel =
        cities.find((c) => c.value === form.locationCity)?.label ?? form.locationCity;
      location = {
        addressLine: form.locationAddress.trim(),
        cityCode: form.locationCity,
      };
      try {
        const { data } = await apiFetch<{ lat: number; lng: number; cityCode: string | null }[]>(
          `/api/v1/geocode/search?q=${encodeURIComponent(`${form.locationAddress.trim()}, ${cityLabel}`)}`,
        );
        const match = data?.[0];
        if (match) {
          location.cityCode = match.cityCode ?? form.locationCity;
          location.location = { lat: match.lat, lng: match.lng };
        }
      } catch {
        // Geocode down: keep the typed address + city, without a pin.
      }
    }

    try {
      let saved: JobView;
      if (job) {
        const path = companyId
          ? `/api/v1/companies/${companyId}/jobs/${job.id}`
          : `/api/v1/jobs/${job.id}`;
        const { data } = await apiFetch<JobView>(path, {
          method: 'PATCH',
          body: {
            ...body,
            shift: job.shift === form.shift ? undefined : body.shift,
          },
        });
        saved = data;
        toast.success('Job updated');
      } else {
        const targetCompanyId = companyId ?? selectedCompanyId;
        const createBody = companyId
          ? { ...body, location }
          : { ...body, companyId: targetCompanyId, location };
        const fingerprint = JSON.stringify(createBody);
        const key =
          idempotencyKeys.current.get(fingerprint) ??
          (() => {
            const generated = crypto.randomUUID();
            idempotencyKeys.current.set(fingerprint, generated);
            return generated;
          })();
        const path = companyId ? `/api/v1/companies/${companyId}/jobs` : '/api/v1/jobs';
        const { data } = await apiFetch<JobView>(path, {
          method: 'POST',
          body: createBody,
          idempotencyKey: key,
        });
        saved = data;
        idempotencyKeys.current.clear();
        toast.success('Job is live');
      }

      onSaved?.(saved);
      if (!onSaved) {
        router.push(redirectTo);
        router.refresh();
      }
    } catch (reason) {
      setError(
        reason instanceof ApiClientError ? friendlyApiError(reason) : 'Could not save this job',
      );
    } finally {
      setPending(false);
    }
  }

  const canSubmit =
    form.title.trim().length >= 3 &&
    Boolean(form.categoryCode) &&
    form.description.trim().length >= 10 &&
    Number(form.vacancies) >= 1 &&
    (form.shift !== 'ROTATING' ||
      (Number.isInteger(Number(form.shiftHours)) &&
        Number(form.shiftHours) >= 1 &&
        Number(form.shiftHours) <= 24)) &&
    (Boolean(job) ||
      (form.locationAddress.trim().length >= 3 && form.locationCity.trim().length >= 2)) &&
    (Boolean(job) || Boolean(companyId) || Boolean(selectedCompanyId));

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      {!job && !companyId && (
        <FormField label="Company" required>
          <Select
            value={selectedCompanyId}
            onChange={(event) => setSelectedCompanyId(event.target.value)}
            options={companyOptions}
            placeholder="Select a verified company"
          />
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Job title" required className="sm:col-span-2">
          <Input
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
          />
        </FormField>
        <FormField label="Category" required>
          <Select
            value={form.categoryCode}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                categoryCode: event.target.value,
              }))
            }
            options={categoryOptions}
            placeholder="Select category"
          />
        </FormField>
        <FormField label="Job type" required>
          <Select
            value={form.jobType}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                jobType: event.target.value as JobType,
              }))
            }
            options={jobTypeOptions}
          />
        </FormField>
        <FormField label="Shift" required>
          <Select
            value={form.shift}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                shift: event.target.value as ShiftType,
              }))
            }
            options={shiftOptions}
          />
        </FormField>
        <FormField label="Work location" required className="sm:col-span-2">
          <Input
            value={form.locationAddress}
            onChange={(event) =>
              setForm((current) => ({ ...current, locationAddress: event.target.value }))
            }
            placeholder="Block 1, Gulshan-e-Iqbal"
          />
        </FormField>
        <FormField label="City" required>
          <Select
            value={form.locationCity}
            onChange={(event) =>
              setForm((current) => ({ ...current, locationCity: event.target.value }))
            }
            options={cityOptions}
            placeholder={cities.length ? 'Choose the city' : 'Loading cities…'}
          />
        </FormField>
        {form.shift === 'ROTATING' && (
          <FormField label="Hours per shift" required>
            <Input
              type="number"
              min="1"
              max="24"
              value={form.shiftHours}
              onChange={(event) =>
                setForm((current) => ({ ...current, shiftHours: event.target.value }))
              }
            />
          </FormField>
        )}
        <FormField label="Gender preference">
          <Select
            value={form.genderPreference}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                genderPreference: event.target.value as GenderPreference,
              }))
            }
            options={GENDER_PREFERENCES.map((value) => ({
              value,
              label: GENDER_PREFERENCE_LABELS[value],
            }))}
          />
        </FormField>
        <FormField label="Vacancies" required>
          <Input
            type="number"
            min="1"
            max="9999"
            value={form.vacancies}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                vacancies: event.target.value,
              }))
            }
          />
        </FormField>
        <FormField label="Salary minimum (PKR/mo)">
          <Input
            type="number"
            min="0"
            value={form.salaryMin}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                salaryMin: event.target.value,
              }))
            }
          />
        </FormField>
        <FormField label="Salary maximum (PKR/mo)">
          <Input
            type="number"
            min="0"
            value={form.salaryMax}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                salaryMax: event.target.value,
              }))
            }
          />
        </FormField>
        <FormField label="Description" required className="sm:col-span-2">
          <Textarea
            rows={5}
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
        </FormField>
      </div>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
      <div className="border-border bg-surface sticky -bottom-4 flex justify-end gap-2 border-t px-1 pt-3 pb-4">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel ?? (() => router.back())}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button type="submit" loading={pending} disabled={!canSubmit || pending}>
          {job ? 'Save changes' : 'Create job draft'}
        </Button>
      </div>
    </form>
  );
}
