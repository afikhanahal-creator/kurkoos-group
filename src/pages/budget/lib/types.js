/* parents before children: the order a backup is written back in */
export const TABLES = ['bud_projects', 'bud_categories', 'bud_suppliers', 'bud_units', 'bud_lines', 'bud_expenses', 'bud_controls', 'bud_stages', 'bud_baselines', 'bud_reminders', 'bud_settings', 'bud_shares']
export const emptyDB = () => ({
  bud_projects: [],
  bud_categories: [],
  bud_suppliers: [],
  bud_units: [],
  bud_lines: [],
  bud_expenses: [],
  bud_controls: [],
  bud_stages: [],
  bud_baselines: [],
  bud_reminders: [],
  bud_settings: [{ id: 1, recipients: [], wa_enabled: false, wa_overrun: true, near_pct: 85, auto_mark_paid: false }],
  bud_shares: [],
})
