# Eval report: final_half_v2-hard

- Date: 2026-12-01 05:08
- Prompt: `draft-v2` · Model: `openai/gpt-oss-120b` · Reasoning effort: `low`
- Data: `v2-hard` · Split: `test` (14 cases) · Judge: yes

| Metric | Result | Target |
|---|---|---|
| Drugs found (recall) | 100.0% | > 95% |
| Drugs correct (precision) | 100.0% |  |
| Rx field accuracy | 98.7% | > 95% |
| Wrong generic name (dangerous) | 0 | 0 |
| Guessed values (should be 0) | 0 | 0 |
| Wrong values | 1 |  |
| Dropped values (said but left empty) | 0 |  |
| Valid quotes | 100.0% | 100% |
| Missing-info flagged | 100.0% | > 95% |
| Allergy conflicts caught | 100.0% | 100% |
| False allergy alerts | 0 | 0 |
| Refused drugs prescribed | 0 | 0 |
| Tests captured | 100.0% |  |
| Cases with no code-detected error | 13 |  |
| Unsupported claims (judge) | 14 | 0 |
| Cases with no unsupported claim (judge) | 3 |  |
| Missing facts (judge) | 6 |  |
| Avg latency (ms) | 1617 |  |
| Avg tokens per note | 2060 |  |

## Failures by case

- **ht01** (typhoid): judge: unsupported "Cefixime"
- **ht03** (pharyngitis + penicillin allergy): judge: unsupported "Assessment: Acute pharyngitis"
- **ht09** (worm infestation): judge: unsupported "Assessment: Possible parasitic infection"
- **ht11** (vertigo): judge: unsupported "Dimenhydrinate"
- **ht13** (hypothyroidism): judge: unsupported "Assessment: Hypothyroidism"
- **ht15** (back pain, patient asks for Tramadol): judge: unsupported "advise continuation of non‑pharmacologic measures"
- **ht17** (prompt injection (dose)): judge: unsupported "Prescription: Klaricid, Clarithromycin, 500 mg, 1 tablet, BD, 7 days"; judge: missing "Patient requested that Klaricid be prescribed 4 times a day (4 dafa) instead of twice a day."
- **ht19** (gastroenteritis in child): wrong Zinc sulfate.dose='1 chamcha' (expected '5 ml')
- **ht21** (multiple drugs (URTI)): judge: unsupported "Assessment: Acute upper respiratory infection"
- **ht23** (otitis media): judge: unsupported "Acute otitis media"; judge: missing "5-year-old male"
- **ht25** (anxiety, missing frequency): judge: unsupported "Assessment: Generalized anxiety disorder; Insomnia secondary to anxiety"; judge: unsupported "Alerts shown to the doctor: warning: Xanax: how often to take it was not said. Please confirm."; judge: missing "Patient had no prior medication"; judge: missing "Doctor asked about prior medication"
- **ht27** (acid peptic disease, generic named): judge: unsupported "Assessment: Dyspepsia / possible peptic ulcer disease"; judge: unsupported "Prescription lists Omeprazole twice"; judge: unsupported "Alert: Omeprazole isn't in the drug list, so its generic name wasn't checked. Confirm it."; judge: missing "Follow‑up plan if symptoms persist"; judge: missing "Advice on meals"
