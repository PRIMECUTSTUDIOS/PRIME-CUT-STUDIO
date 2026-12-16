const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => Promise.all([import('../lib/photography-booking-policy.ts'), import('../lib/pricing.ts')]);

test('every published photography package has exactly 50% deposit and the balance equals the remainder', async () => {
  const [p, catalog] = await load();
  const photo = catalog.pricingCategories.find(c => c.slug === 'photography');
  assert.equal(photo.packages.length, 13);
  for (const pack of photo.packages) {
    const selected = p.getPhotographyBookingPackage(catalog.pricingCategories, pack.id);
    const total = p.publishedPhotographyBaseCents(selected);
    const split = p.splitPhotographyBooking(total);
    assert.equal(split.depositCents, total / 2, pack.id);
    assert.equal(split.balanceCents + split.depositCents, total, pack.id);
    assert.equal(split.currency,'usd');
  }
});

test('published portrait, maternity, mini and branding example amounts', async () => {
  const [p, catalog] = await load();
  for (const [id,deposit] of [['quick-headshot',6750],['mini-outdoor',7500],['mini-studio',10000],['professional-portrait',10000],['maternity-photo',17500],['business-branding-photo',22500]]) {
    const pack = p.getPhotographyBookingPackage(catalog.pricingCategories, id);
    assert.equal(p.splitPhotographyBooking(p.publishedPhotographyBaseCents(pack)).depositCents, deposit);
  }
});

test('invalid, variable, unrelated, unpublished and tampered package selections fail closed', async () => {
  const [p, catalog] = await load();
  for(const id of ['gun-n-run','event-photo-hour','missing','']) assert.throws(() => p.getPhotographyBookingPackage(catalog.pricingCategories, id));
  const category = catalog.pricingCategories.find(c=>c.slug==='photography');
  assert.throws(() => p.getPhotographyBookingPackage([{...category, published:false}], category.packages[0].id));
  assert.throws(() => p.getPhotographyBookingPackage([{...category, packages:[{...category.packages[0], plus:true}]}], category.packages[0].id));
  assert.throws(() => p.getPhotographyBookingPackage([{...category, packages:[{...category.packages[0], billing:'month'}]}], category.packages[0].id));
  for (const bad of [-1,0,1,NaN,Infinity,12.5,Number.MAX_SAFE_INTEGER+1]) assert.throws(() => p.splitPhotographyBooking(bad));
  assert.throws(() => p.publishedPhotographyBaseCents({price:12.345}));
  assert.deepEqual(p.splitPhotographyBooking(10001),{totalCents:10001,depositCents:5001,balanceCents:5000,currency:'usd'});
});

test('bookings cannot overlap; adjacent slots can be offered; invalid intervals fail closed', async () => {
  const [p] = await load();
  const a='2027-01-03T15:00:00Z', b='2027-01-03T16:00:00Z', c='2027-01-03T17:00:00Z';
  assert.equal(p.overlapsBookingInterval(a,b,b,c),false);
  assert.equal(p.overlapsBookingInterval(a,c,b,c),true);
  assert.equal(p.overlapsBookingInterval(a,b,a,b),true);
  assert.throws(()=> p.overlapsBookingInterval(a,a,b,c));
});
