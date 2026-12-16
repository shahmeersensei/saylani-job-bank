'use client';

import { motion } from 'framer-motion';

export function StoriesSection() {
  return (
    <section className="w-full px-4 md:px-[60px]">
      <div className="mx-auto flex max-w-[1320px] flex-col items-center gap-10 py-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.5 }}
          className="flex max-w-[652px] flex-col items-center gap-2 text-center"
        >
          <span className="text-[16px] leading-[22px] font-medium text-[#8CC641]">Stories</span>
          <h2 className="text-[26px] leading-[1.3] font-semibold text-black sm:text-[32px] sm:leading-[45px]">
            Stories from candidates and employers
          </h2>
          <p className="max-w-[490px] text-[15px] leading-[22px] font-normal text-[#787878]">
            Stories will appear here when candidates and employers choose to share them publicly.
          </p>
        </motion.div>

        <div className="w-full rounded-[24px] border border-black/5 bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-base font-medium text-black">No published success stories yet.</p>
          <p className="mt-2 text-sm text-black/60">
            We will share candidate and employer stories here when they are available for public
            use.
          </p>
        </div>
      </div>
    </section>
  );
}
