interface AboutShowcaseProps {
  partners: string[];
}

export function AboutShowcase({ partners }: AboutShowcaseProps) {
  const uniquePartners = [...new Set(partners)];

  return (
    <section className="border-t border-gray-100 bg-white py-14">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-normal text-black">Verified employers</h2>
            <p className="mt-1 text-lg font-normal text-black">
              Employers currently on the platform
            </p>
          </div>

          {uniquePartners.length > 0 ? (
            <ul className="flex flex-wrap items-center gap-3">
              {uniquePartners.map((partner) => (
                <li
                  key={partner}
                  className="rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-sm font-medium text-gray-800"
                >
                  {partner}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">No verified employers to display yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}
