(() => {
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const themeToggle = document.querySelector(".theme-toggle");
  const rulerTrack = document.querySelector(".ruler-track");
  const rulerLinks = [...document.querySelectorAll(".edge-ruler .ruler-item")];
  const rulerProgressLine = document.querySelector(".ruler-progress-line");
  const rulerNeedle = document.querySelector(".ruler-needle");
  const rulerDepthVal = document.getElementById("ruler-depth-val");
  const mobileLinks = [...document.querySelectorAll(".mobile-chapter-link")];
  const mobilePill = document.querySelector(".mobile-chapter-pill");
  const mobileMenu = document.getElementById("mobile-chapter-menu");
  const mobileCurrent = document.getElementById("mobile-pill-current");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches;

  /* ------------------------------------------------------------------------
     Theme Toggle (Dark-First with Light Lab Blueprint Mode)
     ------------------------------------------------------------------------ */
  const getStoredTheme = () => {
    try {
      return localStorage.getItem("theme");
    } catch {
      return null;
    }
  };

  const storeTheme = (theme) => {
    try {
      localStorage.setItem("theme", theme);
    } catch {
      // Ignore storage failures; current session theme still updates.
    }
  };

  const applyTheme = (theme) => {
    const isLight = theme === "light";
    document.documentElement.dataset.theme = theme;
    themeToggle?.setAttribute("aria-pressed", String(isLight));
    themeToggle?.setAttribute(
      "aria-label",
      isLight ? "Switch to dark event display mode" : "Switch to light lab blueprint mode"
    );
  };

  applyTheme(getStoredTheme() || document.documentElement.dataset.theme || "dark");

  themeToggle?.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    storeTheme(next);
  });

  /* ------------------------------------------------------------------------
     Edge Ruler & Mobile Chapter Drawer Scroll-Spy + Section Chromatic State
     ------------------------------------------------------------------------ */
  const sectionIds = rulerLinks
    .map((link) => link.dataset.section)
    .filter(Boolean);
  const trackedSections = sectionIds
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const setActiveSection = (id) => {
    if (!id) return;
    document.body.dataset.activeSection = id;
    rulerLinks.forEach((link) => {
      const active = link.dataset.section === id;
      link.classList.toggle("is-active", active);
      if (active && mobileCurrent) {
        const idx = link.querySelector(".ruler-index")?.textContent?.trim() || "";
        const label = link.querySelector(".ruler-label")?.textContent?.trim() || "";
        if (idx && label) {
          mobileCurrent.textContent = `${idx} · ${label}`;
        }
      }
    });
    mobileLinks.forEach((link) => {
      link.classList.toggle("is-active", link.dataset.section === id);
    });
  };

  document.body.dataset.activeSection = "top";

  if (trackedSections.length > 0) {
    const spyObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visible) {
          setActiveSection(visible.target.id);
        }
      },
      {
        rootMargin: "-22% 0px -58% 0px",
        threshold: [0.08, 0.25, 0.5],
      }
    );

    trackedSections.forEach((section) => spyObserver.observe(section));
  }

  /* Mobile Chapter Drawer */
  const setMobileMenuOpen = (open) => {
    if (!mobileMenu || !mobilePill) return;
    mobileMenu.hidden = !open;
    mobilePill.setAttribute("aria-expanded", String(open));
  };

  mobilePill?.addEventListener("click", (event) => {
    event.stopPropagation();
    const isOpen = mobilePill.getAttribute("aria-expanded") === "true";
    setMobileMenuOpen(!isOpen);
  });

  mobileMenu?.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (link) {
      setMobileMenuOpen(false);
    }
  });

  document.addEventListener("click", (event) => {
    if (
      mobileMenu &&
      !mobileMenu.hidden &&
      !event.target.closest(".mobile-chapter-wrap")
    ) {
      setMobileMenuOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mobileMenu && !mobileMenu.hidden) {
      setMobileMenuOpen(false);
      mobilePill?.focus();
    }
  });

  /* ------------------------------------------------------------------------
     Experience & Service Tabbed Console
     ------------------------------------------------------------------------ */
  document.querySelectorAll("[data-tabs]").forEach((tabRoot) => {
    const tabs = [...tabRoot.querySelectorAll('[role="tab"]')];
    const panels = [...tabRoot.querySelectorAll('[role="tabpanel"]')];

    const activateTab = (targetTab, focusTab = false) => {
      const targetPanelId = targetTab.getAttribute("aria-controls");
      tabs.forEach((tab) => {
        const selected = tab === targetTab;
        tab.classList.toggle("is-active", selected);
        tab.setAttribute("aria-selected", String(selected));
        tab.setAttribute("tabindex", selected ? "0" : "-1");
      });
      panels.forEach((panel) => {
        panel.hidden = panel.id !== targetPanelId;
      });
      if (focusTab) {
        targetTab.focus();
      }
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activateTab(tab));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = null;
        if (event.key === "ArrowRight") {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = tabs.length - 1;
        }
        if (nextIndex !== null) {
          event.preventDefault();
          activateTab(tabs[nextIndex], true);
        }
      });
    });
  });

  /* ------------------------------------------------------------------------
     Pointer Spotlight on Glass Cards
     ------------------------------------------------------------------------ */
  if (finePointer) {
    document.querySelectorAll(".glass-card").forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
        card.style.setProperty("--my", `${event.clientY - rect.top}px`);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Telemetry Index Decode + Staggered Editorial Reveal
     ------------------------------------------------------------------------ */
  const HEX_GLYPHS = "0123456789ABCDEF";
  const decodeIndex = (el) => {
    if (!el || el.dataset.decoded === "1") return;
    el.dataset.decoded = "1";
    const finalText = el.textContent.trim();
    if (!finalText) return;

    const totalFrames = 8;
    let frame = 0;
    const step = () => {
      frame += 1;
      if (frame >= totalFrames) {
        el.textContent = finalText;
        return;
      }
      const lockedCount = Math.floor((frame / totalFrames) * finalText.length);
      let out = "";
      for (let i = 0; i < finalText.length; i++) {
        if (i < lockedCount) {
          out += finalText[i];
        } else {
          out += HEX_GLYPHS[Math.floor(Math.random() * HEX_GLYPHS.length)];
        }
      }
      el.textContent = out;
      setTimeout(() => requestAnimationFrame(step), 36);
    };
    requestAnimationFrame(step);
  };

  if (!reducedMotion && "IntersectionObserver" in window) {
    [".research-bento", ".pub-list", ".talks-grid", ".timeline"].forEach((selector) => {
      document.querySelectorAll(selector).forEach((group) => {
        const children = [...group.children].filter((el) =>
          el.matches(".research-card, .pub-card, .talk-card, .timeline-item")
        );
        children.forEach((child, idx) => {
          child.style.setProperty("--reveal-delay", `${(idx % 4) * 80}ms`);
        });
      });
    });

    const revealTargets = [
      ...document.querySelectorAll(
        ".module-header, .research-card, .pub-card, .talk-card, .timeline-item, .console-tabs, .contact-card"
      ),
    ];

    if (revealTargets.length > 0) {
      document.documentElement.classList.add("has-reveal");
      revealTargets.forEach((el) => el.classList.add("reveal-target"));

      const revealObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              if (entry.target.classList.contains("module-header")) {
                decodeIndex(entry.target.querySelector(".module-num"));
              }
              observer.unobserve(entry.target);
            }
          });
        },
        {
          rootMargin: "0px 0px -6% 0px",
          threshold: 0.05,
        }
      );

      revealTargets.forEach((el) => revealObserver.observe(el));
    }
  }

  /* ------------------------------------------------------------------------
     Auto-Sleeping Optical-Damped Scroll Choreography Engine
     ------------------------------------------------------------------------ */
  const polarFar = document.querySelector(".polar-layer-far");
  const polarNear = document.querySelector(".polar-layer-near");
  const heroSection = document.getElementById("top");
  const heroCopy = document.querySelector(".hero-copy");
  const heroHighlights = document.querySelector(".hero-highlights");
  const heroEmblemWrap = document.querySelector(".hero-emblem-wrap");
  const heroEmblemSvg = document.querySelector(".hero-emblem .emblem-svg");
  const scrollTimeline = document.querySelector("[data-scroll-timeline]");
  const timelineItems = scrollTimeline
    ? [...scrollTimeline.querySelectorAll(".timeline-item")]
    : [];

  const updateStaticRuler = (scrollY) => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = clamp(scrollY / maxScroll, 0, 1);

    if (rulerProgressLine) {
      rulerProgressLine.style.transform = `scaleY(${p.toFixed(4)})`;
    }
    if (rulerNeedle && rulerTrack) {
      const travel = Math.max(0, rulerTrack.clientHeight - 7);
      rulerNeedle.style.transform = `translate3d(0, ${(p * travel).toFixed(1)}px, 0)`;
    }
    if (rulerDepthVal) {
      rulerDepthVal.textContent = p.toFixed(2);
    }

    if (trackedSections.length > 0) {
      const nearBottom = window.innerHeight + scrollY >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveSection(trackedSections[trackedSections.length - 1].id);
      } else if (scrollY < 80) {
        setActiveSection("top");
      }
    }
  };

  if (reducedMotion) {
    timelineItems.forEach((item) => item.classList.add("is-lit"));
    if (scrollTimeline) {
      scrollTimeline.style.setProperty("--beam-progress", "1");
    }
    updateStaticRuler(window.scrollY);
    window.addEventListener("scroll", () => updateStaticRuler(window.scrollY), { passive: true });
    window.addEventListener("resize", () => updateStaticRuler(window.scrollY), { passive: true });
  } else {
    let targetY = window.scrollY;
    let smoothY = window.scrollY;
    let scrollRafId = null;

    const renderScrollFrame = (currentY) => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = clamp(currentY / maxScroll, 0, 1);

      /* 1. Polar Detector Two-Layer Depth Parallax */
      if (polarFar) {
        polarFar.style.transform = `rotate(${(p * 18).toFixed(2)}deg) scale(${(1 + p * 0.08).toFixed(4)})`;
      }
      if (polarNear) {
        polarNear.style.transform = `translate3d(0, ${(-p * 36).toFixed(1)}px, 0) rotate(${(-p * 28).toFixed(2)}deg)`;
      }

      /* 2. Continuous Vernier Laser Ruler & Beam-Depth Readout */
      updateStaticRuler(currentY);

      /* 3. Hero Depth Recession & Emblem Counter-Rotation (desktop/tablet > 760px) */
      if (heroSection) {
        const heroH = Math.max(1, heroSection.offsetHeight);
        if (window.innerWidth > 760) {
          const heroP = clamp(currentY / (heroH * 0.92), 0, 1);
          const copyY = (-heroP * 22).toFixed(1);
          const copyScale = (1 - heroP * 0.025).toFixed(4);
          const copyOpacity = (1 - heroP * 0.65).toFixed(3);
          const copyTransform = `translate3d(0, ${copyY}px, 0) scale(${copyScale})`;

          if (heroCopy) {
            heroCopy.style.transform = copyTransform;
            heroCopy.style.opacity = copyOpacity;
          }
          if (heroHighlights) {
            heroHighlights.style.transform = copyTransform;
            heroHighlights.style.opacity = copyOpacity;
          }
          if (heroEmblemWrap) {
            heroEmblemWrap.style.transform = `translate3d(0, ${(-heroP * 16).toFixed(1)}px, 0) scale(${(1 - heroP * 0.12).toFixed(4)})`;
            heroEmblemWrap.style.opacity = (1 - heroP * 0.72).toFixed(3);
          }
          if (heroEmblemSvg) {
            heroEmblemSvg.style.transform = `rotate(${(-heroP * 44).toFixed(2)}deg)`;
          }
        } else {
          if (heroCopy) {
            heroCopy.style.transform = "";
            heroCopy.style.opacity = "";
          }
          if (heroHighlights) {
            heroHighlights.style.transform = "";
            heroHighlights.style.opacity = "";
          }
          if (heroEmblemWrap) {
            heroEmblemWrap.style.transform = "";
            heroEmblemWrap.style.opacity = "";
          }
          if (heroEmblemSvg) {
            heroEmblemSvg.style.transform = "";
          }
        }
      }

      /* 4. Scroll-Drawn Education Particle-Track Timeline */
      if (scrollTimeline) {
        const rect = scrollTimeline.getBoundingClientRect();
        const triggerY = window.innerHeight * 0.62;
        const beamP = clamp((triggerY - rect.top) / Math.max(1, rect.height), 0, 1);
        scrollTimeline.style.setProperty("--beam-progress", beamP.toFixed(4));

        const beamTipY = rect.top + beamP * rect.height + 6;
        timelineItems.forEach((item) => {
          const itemRect = item.getBoundingClientRect();
          item.classList.toggle("is-lit", itemRect.top + 28 <= beamTipY);
        });
      }
    };

    const stepScroll = () => {
      const diff = targetY - smoothY;
      if (Math.abs(diff) < 0.25) {
        smoothY = targetY;
        renderScrollFrame(smoothY);
        scrollRafId = null;
        return;
      }
      smoothY += diff * 0.14;
      renderScrollFrame(smoothY);
      scrollRafId = requestAnimationFrame(stepScroll);
    };

    const wakeScroll = () => {
      targetY = window.scrollY;
      if (scrollRafId === null) {
        scrollRafId = requestAnimationFrame(stepScroll);
      }
    };

    renderScrollFrame(window.scrollY);
    window.addEventListener("scroll", wakeScroll, { passive: true });
    window.addEventListener(
      "resize",
      () => {
        targetY = window.scrollY;
        renderScrollFrame(smoothY);
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------------
     Copy Email Action
     ------------------------------------------------------------------------ */
  document.querySelectorAll("[data-copy-email]").forEach((button) => {
    const defaultLabel = button.textContent.trim();
    let timerId = null;

    button.addEventListener("click", async () => {
      const email = button.getAttribute("data-copy-email") || "";
      if (!email) return;

      let copied = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(email);
          copied = true;
        } catch {
          copied = false;
        }
      }

      if (!copied) {
        const helper = document.createElement("textarea");
        helper.value = email;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        try {
          copied = document.execCommand("copy");
        } catch {
          copied = false;
        }
        document.body.removeChild(helper);
      }

      if (copied) {
        button.textContent = "Copied!";
        button.classList.add("is-copied");
        if (timerId) clearTimeout(timerId);
        timerId = setTimeout(() => {
          button.textContent = defaultLabel;
          button.classList.remove("is-copied");
        }, 2000);
      }
    });
  });
})();
