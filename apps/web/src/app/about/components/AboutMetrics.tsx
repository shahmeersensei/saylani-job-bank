interface AboutMetricsProps {
  jobCount: number;
  partnerCount: number;
  branchCount: number;
}

export function AboutMetrics({ jobCount, partnerCount, branchCount }: AboutMetricsProps) {
  const stats = [
    {
      value: jobCount.toLocaleString('en-PK'),
      label: 'Public job listings',
      title: 'Job Listings',
      color: 'text-[#8CC641]',
    },
    {
      value: partnerCount.toLocaleString('en-PK'),
      label: 'Employers verified on the platform',
      title: 'Verified Employers',
      color: 'text-[#0072BB]',
    },
    {
      value: branchCount.toLocaleString('en-PK'),
      label: 'Active Saylani branches',
      title: 'Active Branches',
      color: 'text-[#10261A]',
    },
  ];

  return (
    <section className="bg-[#F9F9F9] pb-16">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s, idx) => (
            <div
              key={s.title}
              className="relative rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-xs"
            >
              <p className={`text-[36px] leading-tight font-bold ${s.color}`}>{s.value}</p>
              <p className="mt-1 text-sm font-normal text-gray-500">{s.label}</p>
              {idx < stats.length - 1 && (
                <div className="absolute top-1/2 right-0 hidden h-12 w-px -translate-y-1/2 bg-gray-200 lg:block" />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
