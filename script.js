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
