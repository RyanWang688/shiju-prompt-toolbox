// The old studies use a 900 x 500 design coordinate system. Keep drawing
// and pointer conversion on the same scale when the sidebar stacks below.
function scaleFactor() {
  const frame = document.getElementById('stage');
  return frame.classList.contains('stacked-study')
    ? Math.min(innerWidth / 612, innerHeight / frame.offsetHeight)
    : Math.min(innerWidth / 900, innerHeight / 500);
}
(() => {
  const frame = document.getElementById('stage');
  function fit() {
    frame.classList.toggle('stacked-study', innerWidth < 520 && innerHeight > innerWidth);
    frame.style.transform = `translate(-50%,-50%) scale(${scaleFactor()})`;
  }
  const observer = new ResizeObserver(fit);
  observer.observe(document.body);
  observer.observe(frame);
  fit();
})();