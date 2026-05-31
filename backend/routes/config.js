import express from 'express';

const router = express.Router();

router.get('/tenant', (req, res) => {
  res.json({
    tenant: {
      id: req.tenant.id,
      slug: req.tenant.slug,
      name: req.tenant.name,
      country: req.tenant.country,
      timezone: req.tenant.timezone,
    },
    categories: req.tenant.categories,
    departments: req.tenant.departments,
    authorityLevels: req.tenant.authorityLevels,
    slaHours: req.tenant.slaHours,
  });
});

router.get('/boundaries', (req, res) => {
  const { type, parentCode } = req.query;
  let boundaries = req.tenant.boundaries || [];

  if (type) {
    boundaries = boundaries.filter((boundary) => boundary.type === type);
  }
  if (parentCode) {
    boundaries = boundaries.filter((boundary) => boundary.parentCode === parentCode);
  }

  res.json({ boundaries });
});

export default router;
