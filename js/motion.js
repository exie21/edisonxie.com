(() => {
  // 1. Cursor ambient glow & architectural cell illumination
  const cursorField = document.getElementById("cursor-field");
  const cells = document.querySelectorAll(".arch-cell");

  document.addEventListener("pointermove", (e) => {
    if (cursorField) {
      cursorField.style.background = `radial-gradient(620px circle at ${e.clientX}px ${e.clientY}px, rgba(125, 211, 252, 0.045), transparent 65%)`;
    }
    cells.forEach((cell) => {
      const rect = cell.getBoundingClientRect();
      cell.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      cell.style.setProperty("--my", `${e.clientY - rect.top}px`);
    });
  }, { passive: true });

  // 2. Scroll Progress Rail
  const scrollBar = document.getElementById("scroll-bar");
  function updateScrollBar() {
    if (!scrollBar) return;
    const total = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
    scrollBar.style.width = `${ratio * 100}%`;
  }
  window.addEventListener("scroll", updateScrollBar, { passive: true });
  updateScrollBar();

  // 3. Staggered Scroll Reveals
  const reveals = document.querySelectorAll(".reveal");
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  reveals.forEach((el) => observer.observe(el));
})();
