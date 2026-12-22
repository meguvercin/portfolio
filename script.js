/* © 2026 Mehmet Emin Güvercin, meguvercin.com. All rights reserved. See LICENSE. */
document.getElementById("year").textContent = new Date().getFullYear();

(function intro() {
  var root = document.documentElement;
  var el = document.getElementById("intro");
  if (!el) return;
  if (!root.classList.contains("intro-on")) {
    el.remove();
    return;
  }

  var video = el.querySelector("video");
  var done = false;
  video.preload = "auto";
  var playing = video.play();
  if (playing && playing.catch) playing.catch(function () {});

  function finish() {
    if (done) return;
    done = true;
    try { sessionStorage.setItem("introSeen", "1"); } catch (e) {}
    el.classList.add("is-leaving");
    setTimeout(function () {
      root.classList.remove("intro-on");
      video.pause();
      el.remove();
    }, 800);
    document.removeEventListener("keydown", onKey);
  }

  function onKey(e) {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish();
  }

  el.addEventListener("click", finish);
  el.addEventListener("wheel", finish, { passive: true });
  el.addEventListener("touchmove", finish, { passive: true });
  document.addEventListener("keydown", onKey);
  setTimeout(finish, 3100);
})();

(function tour() {
  var stage = document.querySelector(".tour-stage");
  if (!stage) return;

  // Pointing at a floor lights up both the floor and its label.
  var links = document.querySelectorAll(".tour [data-floor]");
  function mark(floor) {
    links.forEach(function (a) { a.classList.toggle("is-on", a.dataset.floor === floor); });
  }
  links.forEach(function (a) {
    a.addEventListener("pointerenter", function () { mark(a.dataset.floor); });
    a.addEventListener("pointerleave", function () { mark(null); });
    a.addEventListener("focus", function () { mark(a.dataset.floor); });
    a.addEventListener("blur", function () { mark(null); });
  });

  // The film loads and starts from the dark when it is in view, and rests off screen.
  var video = stage.querySelector("video");
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  new IntersectionObserver(function (entries) {
    if (entries[entries.length - 1].isIntersecting) {
      if (!video.src) video.src = video.dataset.src;
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {});
    } else {
      video.pause();
    }
  }, { threshold: 0.35 }).observe(stage);
})();

(function copyMail() {
  var btn = document.querySelector(".copy-mail");
  var status = document.querySelector(".copy-status");
  if (!btn || !navigator.clipboard) {
    if (btn) btn.remove();
    return;
  }
  btn.addEventListener("click", function () {
    navigator.clipboard.writeText(btn.dataset.email).then(
      function () {
        status.textContent = "Copied";
        setTimeout(function () { status.textContent = ""; }, 2000);
      },
      function () {
        status.textContent = "Couldn't copy. Select the address instead.";
      }
    );
  });
})();
