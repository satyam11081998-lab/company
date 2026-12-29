renderIcons();
responsive();
sync();
startNavigation();
const ctx = $('orb').getContext('2d');
if (ctx) {
  ctx.setTransform(1.5, 0, 0, 1.5, 96, 96);
  const light = ctx.createLinearGradient(-37, -34, 30, 40);
  ['#46cfff', '#4664ff', '#a177fd', '#ff3d68', '#ff9362'].forEach((c, i) => light.addColorStop(i / 4, c));
  let last = -200;
  function animate(t) {
    if (t - last > 55 && !panel.open && !document.hidden) {
      last = t;
      draw(ctx, light, t / 1800 + .7, 0);
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(animate);
  }
  animate(0);
}
