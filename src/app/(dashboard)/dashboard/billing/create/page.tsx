"use client";

import Link from "next/link";
import { Ban, ArrowRight, Wallet, FileText, Users } from "lucide-react";
import { motion, type Variants } from "motion/react";

const springTransition = {
  type: "spring" as const,
  stiffness: 300,
  damping: 25,
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.15,
    },
  },
};

const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 20, scale: 0.96 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: springTransition,
  },
};

export default function CreateBillPage() {
  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="page-title">
              Billing
            </h1>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
              Manage patient billing and payments
            </p>
          </div>
        </motion.div>
      </motion.section>

      {/* ─── Disabled Notice ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="bento-card-premium p-8">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 300, damping: 25 }}
              className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800/50 flex items-center justify-center flex-shrink-0"
            >
              <Ban size={28} className="text-slate-400 dark:text-slate-500" />
            </motion.div>
            <div className="flex-1">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Manual Billing Disabled
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-lg">
                Billing now uses the ledger system. Create treatment plans or investigations
                and record payments through the ledger so balances stay consistent across
                all devices.
              </p>
              <div className="flex flex-wrap gap-3">
                <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    href="/dashboard/billing/due-collection"
                    className="btn-primary"
                  >
                    <Wallet size={16} />
                    Go to Due Collection
                    <ArrowRight size={14} />
                  </Link>
                </motion.div>
                <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    href="/dashboard/patients"
                    className="btn-secondary"
                  >
                    <Users size={16} />
                    Open Patient Ledger
                    <ArrowRight size={14} />
                  </Link>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.section>
    </div>
  );
}
