(function () {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasFineCursor = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* Page loader */
  const loader = document.getElementById("page-loader");
  const LOADER_MS = 2000;

  function hideLoader() {
    document.body.classList.remove("is-loading");
    if (loader) {
      loader.classList.add("is-hidden");
      loader.setAttribute("aria-busy", "false");
    }
  }

  if (prefersReducedMotion) {
    hideLoader();
  } else {
    setTimeout(hideLoader, LOADER_MS);
  }

  /* Scroll progress */
  const scrollProgress = document.getElementById("scroll-progress");

  function updateScrollProgress() {
    if (!scrollProgress) return;
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
    scrollProgress.style.width = `${progress}%`;
  }

  window.addEventListener("scroll", updateScrollProgress, { passive: true });
  updateScrollProgress();

  /* Custom cursor */
  const cursor = document.getElementById("custom-cursor");
  let cursorX = 0;
  let cursorY = 0;
  let ringX = 0;
  let ringY = 0;

  if (hasFineCursor && cursor && !prefersReducedMotion) {
    document.documentElement.classList.add("has-custom-cursor");
    const ring = cursor.querySelector(".custom-cursor__ring");
    const dot = cursor.querySelector(".custom-cursor__dot");

    document.addEventListener("mousemove", (e) => {
      cursorX = e.clientX;
      cursorY = e.clientY;
    });

    function animateCursorRing() {
      ringX += (cursorX - ringX) * 0.18;
      ringY += (cursorY - ringY) * 0.18;
      if (dot) dot.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`;
      if (ring) ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      requestAnimationFrame(animateCursorRing);
    }

    animateCursorRing();

    document.addEventListener("mouseover", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const clickable = target.closest(
        "a, button, input, textarea, select, label, .project-card, .nav__link, .btn, .skill-badge, .back-to-top, .pranava-ai-toggle, .pranava-ai-chip, .pranava-ai-panel__close, .pranava-ai-panel__send, .pranava-ai-chips-toggle"
      );
      document.body.classList.toggle("cursor-hover", Boolean(clickable));
    });
  } else if (cursor) {
    cursor.remove();
  }

  /* Back to top */
  const backToTop = document.getElementById("back-to-top");

  function updateBackToTop() {
    if (!backToTop) return;
    const show = window.scrollY > 480;
    backToTop.classList.toggle("is-visible", show);
    backToTop.hidden = !show;
  }

  window.addEventListener("scroll", updateBackToTop, { passive: true });
  updateBackToTop();

  if (backToTop) {
    backToTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
  }

  /* Section scroll reveal */
  const sectionRevealEls = document.querySelectorAll("main > section.section-reveal");

  const sectionRevealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("section-visible");
          sectionRevealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0, rootMargin: "0px 0px -6% 0px" }
  );

  sectionRevealEls.forEach((section) => {
    if (section.classList.contains("section-visible")) return;
    if (prefersReducedMotion) {
      section.classList.add("section-visible");
    } else {
      sectionRevealObserver.observe(section);
    }
  });

  const nav = document.getElementById("main-nav");
  const toggle = document.getElementById("nav-toggle");
  const backdrop = document.getElementById("nav-backdrop");
  const drawer = document.getElementById("nav-drawer");
  const navLinks = document.querySelectorAll(".nav__link[data-section]");
  const navSectionIds = [...new Set(Array.from(navLinks, (link) => link.dataset.section))];

  const MOBILE_MQ = window.matchMedia("(max-width: 960px)");

  function setMenuOpen(open) {
    nav.classList.toggle("nav--open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.body.style.overflow = open ? "hidden" : "";
    if (MOBILE_MQ.matches) {
      backdrop.hidden = !open;
    } else {
      backdrop.hidden = true;
    }
  }

  toggle.addEventListener("click", () => {
    setMenuOpen(!nav.classList.contains("nav--open"));
  });

  backdrop.addEventListener("click", () => setMenuOpen(false));

  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      if (MOBILE_MQ.matches) setMenuOpen(false);
    });
  });

  MOBILE_MQ.addEventListener("change", () => {
    if (!MOBILE_MQ.matches) setMenuOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("nav--open")) {
      setMenuOpen(false);
      toggle.focus();
    }
  });

  function setActiveSection(sectionId) {
    navLinks.forEach((link) => {
      const active = link.dataset.section === sectionId;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  function updateActiveNav() {
    const hero = document.getElementById("hero");
    const heroBottom = hero ? hero.offsetTop + hero.offsetHeight : 0;

    if (window.scrollY < heroBottom * 0.55) {
      setActiveSection(null);
      return;
    }

    const scrollPos = window.scrollY + window.innerHeight * 0.32;
    let activeId = navSectionIds[0];

    navSectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.offsetTop <= scrollPos) activeId = id;
    });

    setActiveSection(activeId);
  }

  window.addEventListener("scroll", updateActiveNav, { passive: true });
  window.addEventListener("resize", updateActiveNav, { passive: true });
  updateActiveNav();

  /* Typewriter */
  const typewriterEl = document.getElementById("typewriter-text");
  const phrases = [
    "Software Engineer",
    "Applied AI Researcher",
    "MS Data Science @ UNT",
    "Full-Stack & Backend Developer",
  ];
  let phraseIndex = 0;
  let charIndex = 0;
  let isDeleting = false;
  const typeSpeed = 70;
  const deleteSpeed = 40;
  const pauseEnd = 2200;
  const pauseStart = 500;

  function tickTypewriter() {
    const current = phrases[phraseIndex];
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      typewriterEl.textContent = phrases[0];
      return;
    }

    if (isDeleting) {
      typewriterEl.textContent = current.substring(0, charIndex - 1);
      charIndex--;
    } else {
      typewriterEl.textContent = current.substring(0, charIndex + 1);
      charIndex++;
    }

    let delay = isDeleting ? deleteSpeed : typeSpeed;

    if (!isDeleting && charIndex === current.length) {
      delay = pauseEnd;
      isDeleting = true;
    } else if (isDeleting && charIndex === 0) {
      isDeleting = false;
      phraseIndex = (phraseIndex + 1) % phrases.length;
      delay = pauseStart;
    }

    setTimeout(tickTypewriter, delay);
  }

  if (typewriterEl) tickTypewriter();

  /* Contact form */
  const contactForm = document.getElementById("contact-form");
  const contactStatus = document.getElementById("contact-form-status");

  if (contactForm) {
    contactForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!contactForm.reportValidity()) return;
      const data = new FormData(contactForm);
      const name = data.get("name");
      const email = data.get("email");
      const subject = data.get("subject");
      const message = data.get("message");
      const body = `From: ${name} <${email}>\n\n${message}`;
      const mailto = `mailto:pranavachanduri@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      window.location.href = mailto;
      if (contactStatus) {
        contactStatus.textContent = "Opening your email client…";
      }
    });
  }

  /* Scroll reveal */
  const revealElements = document.querySelectorAll("[data-reveal]");
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0, rootMargin: "0px 0px -8% 0px" }
  );

  revealElements.forEach((el) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("is-visible");
    } else {
      revealObserver.observe(el);
    }
  });

  /* Footer year */
  const footerYear = document.getElementById("footer-year");
  if (footerYear) footerYear.textContent = String(new Date().getFullYear());
})();
