## Summary
Describe the evaluation engine enhancement, metric update, or UI change.

## Scientific Integrity Checklist
- [ ] All metrics remain deterministic and reproducible (no stochastic noise)
- [ ] Metric definitions, formulas, and known limitations are documented
- [ ] Simulated demonstration data is clearly labeled

## Verification
- [ ] `pytest -v` passes in `backend/`
- [ ] `npm run build` passes in `frontend/`
