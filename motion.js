.ambient-paused,
.ambient-paused *,
.ambient-paused *::before,
.ambient-paused *::after {
  animation-play-state: paused !important;
}

a {
  transition: color var(--dur-micro) ease;
}

.site-header {
  transition: background-color var(--dur-ui) ease, border-color var(--dur-ui) ease;
}

.dynamic-island {
  transition: transform 440ms var(--spring-snappy), opacity 240ms ease;
}

.school-quick-dock {
  transition: transform 480ms var(--spring-liquid), opacity 260ms ease;
}

.dock-btn {
  transition:
    transform var(--dur-micro) var(--spring-bouncy),
    background-color var(--dur-micro) ease,
    color var(--dur-micro) ease;
}

.btn-a11y,
.nav-cta-btn,
.btn-max-mini,
.qr-code-frame,
.pub-card-thumb-btn,
.chalk-btn,
.btn-refresh,
.gfx-choice-btn {
  transition:
    transform var(--dur-micro) var(--spring-bouncy),
    background-color var(--dur-micro) ease,
    border-color var(--dur-micro) ease,
    color var(--dur-micro) ease,
    opacity var(--dur-micro) ease;
}

.nav-link,
.btn-share-chat,
.btn-copy-mini,
.btn-copy-ticket,
.btn-pub-action,
.pub-filter-chip,
.day-pill,
.grade-pill,
.digital-tab-btn,
.topic-chip,
.cta-reason-card,
.lightbox-zoom-btn,
.lightbox-close-btn,
.lightbox-nav-btn,
.pub-modal-close-btn,
.step-pill,
.form-control,
.widget-block,
.widget-value {
  transition:
    transform var(--dur-micro) var(--ease-out-expo),
    background-color var(--dur-micro) ease,
    border-color var(--dur-micro) ease,
    color var(--dur-micro) ease,
    opacity var(--dur-micro) ease;
}

.btn {
  transition:
    transform var(--dur-ui) var(--spring-bouncy),
    background-color var(--dur-micro) ease,
    border-color var(--dur-micro) ease,
    color var(--dur-micro) ease;
}

.logo-img {
  transition: transform var(--dur-ui) var(--spring-snappy);
}

.elevate-card {
  transition: transform var(--dur-ui) var(--ease-cinema), border-color var(--dur-micro) ease;
}

.bento-watermark {
  transition: transform 520ms var(--ease-cinema), opacity 320ms ease;
}

.holo-sheen {
  transition: opacity 320ms ease;
}

.pub-card-img,
.gallery-img,
.pub-modal-photo-item img {
  transition: transform 580ms var(--ease-cinema), opacity 220ms ease;
}

.teacher-photo {
  transition: opacity 220ms ease, transform 460ms var(--ease-cinema);
}

.gallery-zoom-badge {
  transition: opacity var(--dur-micro) ease, transform var(--dur-micro) var(--ease-out-expo);
}

.lightbox-main-img {
  transition: transform 260ms var(--ease-out-expo), opacity 220ms ease;
}

.scroll-top-btn {
  transition: opacity 260ms ease, transform 360ms var(--spring-snappy);
}

.progress-ring-fill {
  transition: stroke-dashoffset 140ms linear;
}

.steps-progress-bar {
  transition: transform 440ms var(--ease-out-expo);
}

.feedback-card {
  transition: border-color 280ms ease, transform 340ms var(--ease-out-expo), opacity 240ms ease;
}

.chalkboard-content {
  transition: opacity 400ms var(--ease-out-expo), transform 400ms var(--ease-out-expo);
}

.pill-glide-indicator {
  transition:
    clip-path 380ms var(--spring-snappy),
    -webkit-clip-path 380ms var(--spring-snappy),
    opacity 180ms ease;
}

.grade-glide-indicator,
.nav-glide-indicator,
.dtab-glide-indicator,
.gfx-glide-indicator {
  transition: transform 380ms var(--spring-snappy), opacity 200ms ease;
}

.pub-expand-wrap {
  transition: grid-template-rows 380ms var(--ease-out-expo), opacity 260ms ease;
}

.ui-ripple-wave {
  animation: rippleExpand 560ms var(--ease-out-expo) forwards;
  will-change: transform, opacity;
}

.reveal {
  opacity: 1;
  transform: none;
  transition:
    opacity var(--dur-enter) var(--ease-cinema) var(--reveal-delay, 0ms),
    transform var(--dur-enter) var(--ease-cinema) var(--reveal-delay, 0ms);
}

.reveal.reveal-pending {
  opacity: 0;
  transform: translate3d(0, 26px, 0) scale(0.98);
}

.reveal.visible {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
}

.section-header.reveal.reveal-pending .section-title {
  opacity: 0;
  transform: translate3d(0, 18px, 0);
  -webkit-clip-path: inset(0 0 100% 0);
  clip-path: inset(0 0 100% 0);
}

.section-header.reveal.visible .section-title {
  opacity: 1;
  transform: translate3d(0, 0, 0);
  -webkit-clip-path: inset(-8% 0 -14% 0);
  clip-path: inset(-8% 0 -14% 0);
  transition:
    opacity var(--dur-keynote) var(--ease-cinema) 60ms,
    transform var(--dur-keynote) var(--ease-cinema) 60ms,
    clip-path var(--dur-keynote) var(--ease-cinema) 60ms,
    -webkit-clip-path var(--dur-keynote) var(--ease-cinema) 60ms;
}

.elevate-card.reveal.visible {
  transition:
    transform var(--dur-ui) var(--ease-cinema) 0ms,
    border-color var(--dur-micro) ease 0ms,
    opacity var(--dur-enter) var(--ease-cinema) var(--reveal-delay, 0ms);
}

.stats-banner.stats-pending .stat-progress-fill {
  transform: scaleX(0);
}

.stats-banner.stats-animated .stat-progress-fill {
  transform: scaleX(1);
  transition: transform 960ms var(--ease-cinema) 120ms;
}

.spinner {
  animation: spin 0.75s linear infinite;
}

.btn-refresh.loading .icon-refresh {
  animation: spin 0.8s linear infinite;
}

.pub-modal-dialog,
.qr-modal-dialog {
  animation: modalSpringIn 400ms var(--ease-cinema);
}

.lightbox-dialog,
.max-modal-dialog {
  animation: modalSpringIn 360ms var(--ease-cinema);
}

.receipt-box:not(.hidden) {
  animation: modalSpringIn 440ms var(--spring-bouncy);
}

.digital-panel.active,
#form-step:not(.hidden) {
  animation: panelRevealIn 360ms var(--ease-cinema);
}

.widget-value.flash-updated {
  animation: contentPop 360ms var(--ease-out-expo);
}

.diary-lesson-row {
  opacity: 0;
  transform: translate3d(0, 10px, 0);
  animation: springCascadeIn 420ms var(--ease-cinema) forwards;
  animation-delay: min(calc(var(--step, 0) * var(--stagger-step, 48ms)), var(--stagger-cap, 320ms));
}

.diary-lesson-row.no-cascade {
  animation: none;
  opacity: 1;
  transform: none;
}

.chalk-cursor {
  animation: chalkBlink 0.9s infinite;
}

.chalk-cursor.thinking {
  background: #fde047;
  animation: chalkThinkWobble 0.45s ease-in-out infinite alternate;
}

.chalkboard-wet-wipe.wiping {
  animation: wetWipeSweep 700ms var(--ease-in-out) forwards;
}

.skeleton-row::after,
.skeleton-line::after,
.pub-card-media.is-loading::after,
.pub-modal-photo-item.is-loading::before,
.lightbox-img-container.is-loading::before,
.teacher-photo-wrap.is-loading::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(255, 255, 255, 0.72) 50%,
    transparent 100%
  );
  transform: translate3d(-100%, 0, 0);
  animation: skeletonSweep 1.35s var(--ease-in-out) infinite;
  pointer-events: none;
  z-index: 2;
}

.pub-card-media.is-loading::after,
.pub-modal-photo-item.is-loading::before,
.lightbox-img-container.is-loading::before {
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(255, 255, 255, 0.35) 50%,
    transparent 100%
  );
}

.pub-modal-photo-item.is-loading::after,
.lightbox-img-container.is-loading::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 34px;
  height: 34px;
  margin-top: -17px;
  margin-left: -17px;
  border-radius: 50%;
  border: 3px solid rgba(255, 255, 255, 0.22);
  border-top-color: var(--accent-gold);
  animation: spin 0.78s linear infinite;
  pointer-events: none;
  z-index: 3;
}

.ui-ico--ticket .ico-check-draw {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
}

.receipt-box:not(.hidden) .ui-ico--ticket .ico-check-draw {
  animation: drawCheck 540ms var(--ease-out-expo) 120ms forwards;
}

@media (hover: hover) and (pointer: fine) {
  .elevate-card:hover {
    transform: translate3d(0, -5px, 0);
    border-color: var(--border-glow);
  }

  .pillar-card:hover .bento-watermark {
    transform: translate3d(-6px, -4px, 0) scale(1.05);
  }

  .btn:hover:not(:disabled) {
    transform: translate3d(0, -2px, 0);
  }

  .btn-a11y:hover,
  .nav-cta-btn:hover,
  .btn-max-mini:hover,
  .pub-card-thumb-btn:hover,
  .dock-btn:hover {
    transform: translate3d(0, -1px, 0);
  }

  .btn-max-mini:hover {
    opacity: 0.94;
  }

  .digital-tab-btn:hover:not(.active),
  .qr-code-frame:hover {
    transform: translate3d(0, -2px, 0);
  }

  .cta-reason-card:hover {
    transform: translate3d(0, -4px, 0);
  }

  .brand:hover .logo-img {
    transform: scale(1.07);
  }

  .teacher-card:hover .teacher-photo {
    transform: scale(1.06);
  }

  .btn-pub-action:hover .ui-ico,
  .btn-share-chat:hover .ui-ico,
  .btn-copy-mini:hover .ui-ico {
    color: #ffffff;
  }

  .btn-pub-doc:hover .ui-ico {
    color: var(--primary);
  }

  .pub-card-media:hover .pub-card-img,
  .pub-modal-photo-item:hover img {
    transform: scale(1.04);
  }

  .gallery-item:hover .gallery-img {
    transform: scale(1.075);
  }

  .gallery-item:hover .gallery-zoom-badge {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@media (hover: none) {
  .elevate-card:active,
  .btn:active,
  .btn-pub-action:active,
  .topic-chip:active,
  .day-pill:active,
  .grade-pill:active,
  .gfx-choice-btn:active,
  .digital-tab-btn:active,
  .dock-btn:active {
    transform: scale(0.975);
    transition-duration: 110ms;
  }
}

@supports (animation-timeline: scroll()) {
  html[data-gfx-tier="high"] body::after {
    content: "";
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 3px;
    background: linear-gradient(90deg, var(--primary-bright) 0%, #6366f1 52%, var(--accent-gold) 100%);
    transform-origin: left center;
    transform: scaleX(0);
    z-index: var(--z-reading-bar);
    pointer-events: none;
    animation: readingProgressScale linear both;
    animation-timeline: scroll(root block);
  }
}

@supports (animation-timeline: view()) {
  html[data-gfx-tier="high"] .stats-banner,
  html[data-gfx-tier="high"] .cta-card,
  html[data-gfx-tier="high"] .qr-share-banner {
    animation: cinemaFrameExpand linear both;
    animation-timeline: view();
    animation-range: entry 0% cover 28%;
  }
}

html[data-gfx-tier="high"] .hero-content > .badge {
  animation: keynoteRise 520ms var(--ease-cinema) 40ms backwards;
}

html[data-gfx-tier="high"] .hero-content > .hero-title {
  animation: keynoteMaskRise var(--dur-keynote) var(--ease-cinema) 90ms backwards;
}

html[data-gfx-tier="high"] .hero-content > .hero-lead {
  animation: keynoteRise 560ms var(--ease-cinema) 170ms backwards;
}

html[data-gfx-tier="high"] .hero-content > .hero-actions {
  animation: keynoteRise 560ms var(--ease-cinema) 230ms backwards;
}

html[data-gfx-tier="high"] .hero-content > .director-note {
  animation: keynoteRise 540ms var(--ease-cinema) 285ms backwards;
}

html[data-gfx-tier="high"] .hero-content > .chalkboard-card {
  animation: keynoteCardIn 620ms var(--ease-cinema) 330ms backwards;
}

html[data-gfx-tier="high"] .live-widget {
  animation: keynoteCardIn 640ms var(--ease-cinema) 160ms backwards;
}

@supports ((mask-composite: exclude) or (-webkit-mask-composite: xor)) {
  html[data-gfx-tier="high"] .live-widget::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1.5px;
    background: var(--glass-prism-grad);
    -webkit-mask: linear-gradient(#ffffff 0 0) content-box, linear-gradient(#ffffff 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#ffffff 0 0) content-box, linear-gradient(#ffffff 0 0);
    mask-composite: exclude;
    opacity: 0.72;
    pointer-events: none;
    z-index: 3;
    animation: prismOrbit 9s linear infinite;
  }

  html[data-gfx-tier="high"] .stats-banner::after,
  html[data-gfx-tier="high"] .cta-card::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1.5px;
    background: var(--glass-prism-gold);
    -webkit-mask: linear-gradient(#ffffff 0 0) content-box, linear-gradient(#ffffff 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#ffffff 0 0) content-box, linear-gradient(#ffffff 0 0);
    mask-composite: exclude;
    opacity: 0.52;
    pointer-events: none;
    z-index: 2;
    animation: prismOrbit 12s linear infinite;
  }
}

html[data-gfx-tier="high"] .stats-banner::before,
html[data-gfx-tier="high"] .cta-card::before {
  content: "";
  position: absolute;
  inset: -40%;
  background:
    radial-gradient(circle at 30% 35%, rgba(96, 165, 250, 0.24) 0%, transparent 45%),
    radial-gradient(circle at 72% 68%, rgba(251, 191, 36, 0.18) 0%, transparent 42%);
  pointer-events: none;
  z-index: -1;
  animation: auroraDrift 16s var(--ease-in-out) infinite alternate;
}

html[data-gfx-tier="high"] .radar-ping {
  opacity: 0.75;
  animation: radarPulse 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
}

html[data-gfx-tier="high"] .dock-status-dot {
  animation: softPulse 2.2s ease-in-out infinite;
}

html[data-gfx-tier="high"] .lesson-live-pill {
  animation: softPulse 1.6s infinite;
}

html[data-gfx-tier="high"] .widget-weather-card.weather-sky-clear #weather-now-icon .ico-part-moving {
  animation: weatherSunSpin 22s linear infinite;
}

html[data-gfx-tier="high"] .widget-weather-card.weather-sky-rain #weather-now-icon .ico-part-moving {
  animation: weatherPrecipFall 1.9s var(--ease-in-out) infinite;
}

html[data-gfx-tier="high"] .widget-weather-card.weather-sky-snow #weather-now-icon .ico-part-moving {
  animation: weatherSnowFloat 4.2s var(--ease-in-out) infinite;
}

html[data-gfx-tier="high"] .widget-weather-card:not(.weather-sky-clear):not(.weather-sky-rain):not(.weather-sky-snow) #weather-now-icon .ico-part-moving {
  animation: weatherCloudDrift 4.6s var(--ease-in-out) infinite;
}

html[data-gfx-tier="high"] .ui-ico .ico-part-moving {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform var(--dur-ui) var(--spring-snappy);
}

html[data-gfx-tier="high"] .btn::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 28%, rgba(255, 255, 255, 0.34) 50%, transparent 72%);
  transform: translate3d(-135%, 0, 0);
  pointer-events: none;
  transition: transform 540ms var(--ease-cinema);
}

html[data-gfx-tier="high"] .spotlight-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(
    320px circle at var(--mx, -400px) var(--my, -400px),
    var(--spotlight-color),
    transparent 65%
  );
  opacity: 0;
  pointer-events: none;
  transition: opacity 280ms ease;
  z-index: 1;
}

@supports ((mask-composite: exclude) or (-webkit-mask-composite: xor)) {
  html[data-gfx-tier="high"] .spotlight-card::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1.5px;
    background: radial-gradient(
      240px circle at var(--mx, -400px) var(--my, -400px),
      var(--spotlight-border),
      transparent 70%
    );
    -webkit-mask: linear-gradient(#ffffff 0 0) content-box, linear-gradient(#ffffff 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#ffffff 0 0) content-box, linear-gradient(#ffffff 0 0);
    mask-composite: exclude;
    opacity: 0;
    pointer-events: none;
    transition: opacity 280ms ease;
    z-index: 2;
  }
}

@media (hover: hover) and (pointer: fine) {
  html[data-gfx-tier="high"] .hero-backdrop-img {
    transform: scale(var(--hero-zoom, 1.05)) translate3d(0, var(--hero-parallax, 0px), 0);
    will-change: transform;
  }

  html[data-gfx-tier="high"] .hero-section.ambient-paused .hero-backdrop-img {
    will-change: auto;
  }

  html[data-gfx-tier="high"] .btn:hover:not(:disabled)::after {
    transform: translate3d(135%, 0, 0);
  }

  html[data-gfx-tier="high"] .magnetic-target {
    transform: translate3d(var(--mag-x, 0px), var(--mag-y, 0px), 0);
  }

  html[data-gfx-tier="high"] .magnetic-target.is-spring-driven {
    transition: background-color var(--dur-micro) ease, border-color var(--dur-micro) ease, color var(--dur-micro) ease;
  }

  html[data-gfx-tier="high"] .btn.magnetic-target:hover:not(:disabled) {
    transform: translate3d(var(--mag-x, 0px), calc(var(--mag-y, 0px) - 2px), 0);
  }

  html[data-gfx-tier="high"] .nav-cta-btn.magnetic-target:hover {
    transform: translate3d(var(--mag-x, 0px), calc(var(--mag-y, 0px) - 1px), 0);
  }

  html[data-gfx-tier="high"] .scroll-top-btn.visible.magnetic-target {
    transform: translate3d(var(--mag-x, 0px), var(--mag-y, 0px), 0);
  }

  html[data-gfx-tier="high"] .spotlight-grid.is-spotlight-active .spotlight-card::after,
  html[data-gfx-tier="high"] .spotlight-card:hover::after {
    opacity: 1;
  }

  html[data-gfx-tier="high"] .spotlight-card:hover::before {
    opacity: 1;
  }

  html[data-gfx-tier="high"] .holo-card:hover .holo-sheen,
  html[data-gfx-tier="high"] .holo-card.is-spring-driven .holo-sheen {
    opacity: var(--holo-opacity);
  }

  html[data-gfx-tier="high"] .tilt-card.is-spring-driven {
    transition: border-color var(--dur-micro) ease;
    transform: perspective(1000px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translate3d(0, var(--lift-y, 0px), 0);
  }

  html[data-gfx-tier="high"] .tilt-card:not(.is-spring-driven):hover {
    transform: perspective(1000px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translate3d(0, -5px, 0);
  }

  html[data-gfx-tier="high"] .section-emblem:hover .ui-ico .ico-part-moving {
    transform: rotate(16deg) scale(1.12);
  }

  html[data-gfx-tier="high"] a:hover .ui-ico--bell .ico-part-moving,
  html[data-gfx-tier="high"] button:hover .ui-ico--bell .ico-part-moving,
  html[data-gfx-tier="high"] .live-badge-capsule:hover .ui-ico--bell .ico-part-moving {
    animation: bellClapper 540ms var(--ease-out-expo);
  }

  html[data-gfx-tier="high"] a:hover .ui-ico--send .ico-part-moving,
  html[data-gfx-tier="high"] button:hover .ui-ico--send .ico-part-moving {
    transform: translate3d(2.5px, -2.5px, 0) scale(1.1);
  }

  html[data-gfx-tier="high"] a:hover .ui-ico--book .ico-part-moving,
  html[data-gfx-tier="high"] button:hover .ui-ico--book .ico-part-moving {
    transform: scaleX(0.84) translateX(1.5px);
  }

  html[data-gfx-tier="high"] a:hover .ui-ico--shield .ico-accent,
  html[data-gfx-tier="high"] button:hover .ui-ico--shield .ico-accent,
  html[data-gfx-tier="high"] .info-box:hover .ui-ico--shield .ico-accent {
    animation: shieldPulse 720ms var(--ease-out-expo);
  }

  html[data-gfx-tier="high"] a:hover .ui-ico--shield .ico-part-moving,
  html[data-gfx-tier="high"] button:hover .ui-ico--shield .ico-part-moving,
  html[data-gfx-tier="high"] .info-box:hover .ui-ico--shield .ico-part-moving {
    transform: scale(1.15);
  }

  html[data-gfx-tier="high"] .diary-lesson-row:hover .ui-ico .ico-part-moving {
    transform: rotate(12deg) scale(1.12);
  }
}

html[data-gfx-tier="balanced"] .radar-ping {
  display: none;
}

html[data-gfx-tier="balanced"] .lesson-live-pill,
html[data-gfx-tier="balanced"] .dock-status-dot {
  animation: none;
}

html[data-gfx-tier="lite"] {
  scroll-behavior: auto;
}

html[data-gfx-tier="lite"] .reveal,
html[data-gfx-tier="lite"] .reveal.reveal-pending,
html[data-gfx-tier="lite"] .section-header.reveal.reveal-pending .section-title,
html[data-gfx-tier="lite"] .diary-lesson-row,
html[data-gfx-tier="lite"] .stats-banner.stats-pending .stat-progress-fill {
  opacity: 1;
  transform: none;
  animation: none;
  -webkit-clip-path: none;
  clip-path: none;
}

html[data-gfx-tier="lite"] .radar-ping,
html[data-gfx-tier="lite"] .live-widget::after,
html[data-gfx-tier="lite"] .stats-banner::after,
html[data-gfx-tier="lite"] .cta-card::after,
html[data-gfx-tier="lite"] .spotlight-card::before,
html[data-gfx-tier="lite"] .spotlight-card::after,
html[data-gfx-tier="lite"] .stats-banner::before,
html[data-gfx-tier="lite"] .cta-card::before,
html[data-gfx-tier="lite"] .holo-sheen,
html[data-gfx-tier="lite"] .btn::after,
html[data-gfx-tier="lite"] .ui-ripple-wave,
html[data-gfx-tier="lite"] .pill-glide-indicator,
html[data-gfx-tier="lite"] .grade-glide-indicator,
html[data-gfx-tier="lite"] .nav-glide-indicator,
html[data-gfx-tier="lite"] .dtab-glide-indicator,
html[data-gfx-tier="lite"] .gfx-glide-indicator,
html[data-gfx-tier="lite"] .skeleton-row::after,
html[data-gfx-tier="lite"] .skeleton-line::after,
html[data-gfx-tier="lite"] .pub-card-media.is-loading::after,
html[data-gfx-tier="lite"] .pub-modal-photo-item.is-loading::before,
html[data-gfx-tier="lite"] .lightbox-img-container.is-loading::before,
html[data-gfx-tier="lite"] .teacher-photo-wrap.is-loading::after {
  display: none;
  animation: none;
}

html[data-gfx-tier="lite"] .pub-modal-dialog,
html[data-gfx-tier="lite"] .qr-modal-dialog,
html[data-gfx-tier="lite"] .lightbox-dialog,
html[data-gfx-tier="lite"] .max-modal-dialog,
html[data-gfx-tier="lite"] .receipt-box:not(.hidden),
html[data-gfx-tier="lite"] .digital-panel.active,
html[data-gfx-tier="lite"] #form-step:not(.hidden),
html[data-gfx-tier="lite"] .widget-value.flash-updated,
html[data-gfx-tier="lite"] .chalk-cursor,
html[data-gfx-tier="lite"] .chalkboard-wet-wipe.wiping,
html[data-gfx-tier="lite"] .lesson-live-pill,
html[data-gfx-tier="lite"] .dock-status-dot {
  animation: none;
}

html[data-gfx-tier="lite"] .ui-ico--ticket .ico-check-draw {
  stroke-dasharray: none;
  stroke-dashoffset: 0;
  animation: none;
}

html[data-gfx-tier="lite"] .pub-expand-wrap,
html[data-gfx-tier="lite"] .dynamic-island,
html[data-gfx-tier="lite"] .scroll-top-btn,
html[data-gfx-tier="lite"] .steps-progress-bar,
html[data-gfx-tier="lite"] .lightbox-main-img {
  transition: opacity 100ms ease;
}

html[data-gfx-tier="lite"] .elevate-card,
html[data-gfx-tier="lite"] .btn,
html[data-gfx-tier="lite"] .pub-card-img,
html[data-gfx-tier="lite"] .gallery-img,
html[data-gfx-tier="lite"] .teacher-photo,
html[data-gfx-tier="lite"] .logo-img,
html[data-gfx-tier="lite"] .bento-watermark {
  transition: none;
}

@media (hover: hover) and (pointer: fine) {
  html[data-gfx-tier="lite"] .elevate-card:hover,
  html[data-gfx-tier="lite"] .btn:hover:not(:disabled),
  html[data-gfx-tier="lite"] .cta-reason-card:hover,
  html[data-gfx-tier="lite"] .brand:hover .logo-img,
  html[data-gfx-tier="lite"] .pub-card-media:hover .pub-card-img,
  html[data-gfx-tier="lite"] .gallery-item:hover .gallery-img,
  html[data-gfx-tier="lite"] .teacher-card:hover .teacher-photo,
  html[data-gfx-tier="lite"] .pillar-card:hover .bento-watermark {
    transform: none;
  }
}

@keyframes prismOrbit {
  from { --border-angle: 0deg; }
  to { --border-angle: 360deg; }
}

@keyframes keynoteMaskRise {
  from {
    opacity: 0;
    transform: translate3d(0, 26px, 0);
    -webkit-clip-path: inset(0 0 100% 0);
    clip-path: inset(0 0 100% 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    -webkit-clip-path: inset(-6% 0 -12% 0);
    clip-path: inset(-6% 0 -12% 0);
  }
}

@keyframes cinemaFrameExpand {
  from {
    opacity: 0.72;
    transform: translate3d(0, 32px, 0) scale(var(--cinema-scale-start, 0.945));
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes keynoteRise {
  from {
    opacity: 0;
    transform: translate3d(0, 20px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes keynoteCardIn {
  from {
    opacity: 0;
    transform: translate3d(0, 28px, 0) scale(0.972);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes auroraDrift {
  0% {
    transform: translate3d(-4%, -3%, 0) scale(1);
    opacity: 0.85;
  }
  100% {
    transform: translate3d(4%, 3%, 0) scale(1.06);
    opacity: 1;
  }
}

@keyframes rippleExpand {
  0% {
    transform: translate(-50%, -50%) scale(0);
    opacity: 0.65;
  }
  100% {
    transform: translate(-50%, -50%) scale(1);
    opacity: 0;
  }
}

@keyframes readingProgressScale {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

@keyframes bellClapper {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(18deg); }
  55% { transform: rotate(-14deg); }
  80% { transform: rotate(6deg); }
}

@keyframes shieldPulse {
  0% { opacity: 1; }
  40% { opacity: 0.45; }
  100% { opacity: 1; }
}

@keyframes drawCheck {
  to { stroke-dashoffset: 0; }
}

@keyframes chalkBlink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}

@keyframes chalkThinkWobble {
  from { transform: translateY(-3px) rotate(-8deg); }
  to { transform: translateY(3px) rotate(8deg); }
}

@keyframes wetWipeSweep {
  0% { transform: translate3d(-120%, 0, 0); }
  100% { transform: translate3d(120%, 0, 0); }
}

@keyframes radarPulse {
  0% { transform: scale(1); opacity: 0.8; }
  75%, 100% { transform: scale(2.5); opacity: 0; }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@keyframes skeletonSweep {
  to { transform: translate3d(100%, 0, 0); }
}

@keyframes contentPop {
  0% { opacity: 0.3; transform: translate3d(0, 4px, 0); }
  100% { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes springCascadeIn {
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes softPulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.72; }
}

@keyframes weatherSunSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes weatherPrecipFall {
  0%, 100% { transform: translate3d(0, -1px, 0); opacity: 0.95; }
  50% { transform: translate3d(-0.8px, 1.8px, 0); opacity: 0.55; }
}

@keyframes weatherSnowFloat {
  0%, 100% { transform: rotate(0deg) scale(1); }
  50% { transform: rotate(24deg) scale(1.06); }
}

@keyframes weatherCloudDrift {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(1.5px, -0.6px, 0); }
}

@keyframes modalSpringIn {
  from { opacity: 0; transform: translate3d(0, 16px, 0) scale(0.965); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}

@keyframes panelRevealIn {
  from { opacity: 0; transform: translate3d(0, 10px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: 260ms;
  animation-timing-function: var(--ease-cinema);
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }

  body::after {
    display: none !important;
    animation: none !important;
  }

  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }

  .hero-backdrop-img,
  .tilt-card,
  .magnetic-target,
  .pill-glide-indicator,
  .grade-glide-indicator,
  .nav-glide-indicator,
  .dtab-glide-indicator,
  .gfx-glide-indicator,
  .digital-panel.active,
  #form-step:not(.hidden),
  .widget-weather-card #weather-now-icon .ico-part-moving,
  .live-widget::after,
  .stats-banner::before,
  .stats-banner::after,
  .cta-card::before,
  .cta-card::after,
  .holo-sheen,
  .ui-ripple-wave,
  .skeleton-row::after,
  .skeleton-line::after,
  .pub-card-media.is-loading::after,
  .pub-modal-photo-item.is-loading::before,
  .pub-modal-photo-item.is-loading::after,
  .lightbox-img-container.is-loading::before,
  .lightbox-img-container.is-loading::after,
  .teacher-photo-wrap.is-loading::after {
    animation: none !important;
    transition: none !important;
    transform: none !important;
  }

  .reveal,
  .reveal.reveal-pending,
  .section-header.reveal.reveal-pending .section-title,
  .diary-lesson-row,
  .stats-banner.stats-pending .stat-progress-fill {
    opacity: 1 !important;
    transform: none !important;
    -webkit-clip-path: none !important;
    clip-path: none !important;
  }
}

body.visually-impaired::after {
  display: none !important;
  animation: none !important;
}

body.visually-impaired *,
body.visually-impaired *::before,
body.visually-impaired *::after {
  animation: none !important;
  transition: none !important;
  transform: none !important;
}

body.visually-impaired .reveal,
body.visually-impaired .reveal.reveal-pending,
body.visually-impaired .section-header.reveal.reveal-pending .section-title,
body.visually-impaired .diary-lesson-row,
body.visually-impaired .stats-banner.stats-pending .stat-progress-fill {
  opacity: 1 !important;
  -webkit-clip-path: none !important;
  clip-path: none !important;
}
