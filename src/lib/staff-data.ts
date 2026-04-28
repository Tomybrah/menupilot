// Real staff cost data from La Source payroll (Oct 2025 - Mar 2026)
// Serveurs: from monthly Excel files (Pourboires bis sheet)
// Cuisine: from payroll PDF bulletins

export const STAFF_SERVEURS: Record<string, number> = {
  '2025-10': 29037,
  '2025-11': 21218,
  '2025-12': 21521,
  '2026-01': 16971,
  '2026-02': 17915,
  '2026-03': 19430,
}

export const STAFF_CUISINE: Record<string, number> = {
  '2025-10': 21937,
  '2025-11': 22875,
  '2025-12': 18829,
  '2026-01': 19573,
  '2026-02': 17649,
  '2026-03': 18982,
}

// Individual serveurs detail (from Pourboires bis sheets)
export const SERVEURS_DETAIL: Record<string, Record<string, number>> = {
  '2025-10': { PITOVI: 8782, SANTIAGO: 2540, PIERRELOU: 4191, BALTHAZAR: 3692, JHANN: 1808, 'ARNAUD AVRELET': 2845, JANICE: 1960, HARRY: 1070, MONGO: 1990 },
  '2025-11': { PITOVI: 6772, MONGO: 2035, PIERRELOU: 2778, BALTHAZAR: 2591, JANICE: 1555, HARRY: 798, 'ARNAUD AVRELET': 2384, JHANN: 2171 },
  '2025-12': { PITOVI: 5910, MONGO: 2422, JHANN: 3267, BALTHAZAR: 2788, PIERRELOU: 2478, 'ARNAUD AVRELET': 1901, JANICE: 1838, HARRY: 782 },
  '2026-01': { PITOVI: 4807, 'ARNAUD AVRELET': 2451, JHANN: 1530, BALTHAZAR: 2364, MONGO: 1963, JANICE: 805, HARRY: 824, PIERRELOU: 2093 },
  '2026-02': { PITOVI: 5522, MONGO: 2651, 'ARNAUD AVRELET': 178, BALTHAZAR: 2393, JANICE: 957, HARRY: 1023, PIERRELOU: 3020, JHANN: 2053 },
  '2026-03': { PITOVI: 5749, MONGO: 2152, BALTHAZAR: 2103, JANICE: 958, HARRY: 1262, JHANN: 1968, PIERRELOU: 2593, 'ARNAUD AVRELET': 2514 },
}

// Cuisine detail (from payroll PDFs)
export const CUISINE_DETAIL: Record<string, { nom: string; poste: string; brut: number }[]> = {
  '2025-10': [
    { nom: 'DIALLO Amadou', poste: 'Officier', brut: 3297 },
    { nom: 'BA Samba', poste: 'Plongeur', brut: 2355 },
    { nom: 'SUKUMAR', poste: 'Officier', brut: 2605 },
    { nom: 'FERREIRA PEREIRA', poste: 'Chef cuisine', brut: 3664 },
    { nom: 'THIRUMARAN', poste: 'Officier', brut: 2610 },
    { nom: 'SIVAPRAGASAN', poste: 'Homme toutes mains', brut: 2466 },
    { nom: 'BA Djiby', poste: 'Cuisinier', brut: 2869 },
    { nom: 'ARUDSOTHY', poste: 'Plongeur', brut: 2070 },
  ],
  '2026-03': [
    { nom: 'BA Samba', poste: 'Plongeur', brut: 2356 },
    { nom: 'SUKUMAR', poste: 'Officier', brut: 2607 },
    { nom: 'FERREIRA PEREIRA', poste: 'Chef cuisine', brut: 3665 },
    { nom: 'THIRUMARAN', poste: 'Officier', brut: 2611 },
    { nom: 'SIVAPRAGASAN', poste: 'Homme toutes mains', brut: 2468 },
    { nom: 'BA Djiby', poste: 'Cuisinier', brut: 2871 },
    { nom: 'ARUDSOTHY', poste: 'Plongeur', brut: 2404 },
  ],
}
