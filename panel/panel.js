/* © 2026 Mehmet Emin Güvercin, meguvercin.com. All rights reserved. See LICENSE. */
(function () {
  "use strict";

  var API = "https://meguvercin.goatcounter.com/api/v0/stats/";
  var ANAHTAR = "panel-anahtar";
  var DONEM = "panel-donem";
  var VERI = "panel-veri";
  var SAYMA = "skipgc"; /* GoatCounter bu değer "t" iken tarayıcıyı saymaz */
  var SAY_IZNI = "panel-beni-say";
  var ILK_GUN = new Date(2026, 11, 30);
  var TEST = "kurulum-testi";
  var TAZE = 5 * 60 * 1000;

  var DONEMLER = [
    { id: "bugun", ad: "Bugün", tabela: "Bugün", onceki: "Dün", cumle: "Bugün", gun: 1 },
    { id: "7", ad: "7 gün", tabela: "Son 7 gün", onceki: "Önceki 7 gün", cumle: "Son 7 günde", gun: 7 },
    { id: "30", ad: "30 gün", tabela: "Son 30 gün", onceki: "Önceki 30", cumle: "Son 30 günde", gun: 30 },
    { id: "90", ad: "90 gün", tabela: "Son 90 gün", onceki: "Önceki 90", cumle: "Son 90 günde", gun: 90 },
    { id: "365", ad: "1 yıl", tabela: "Son 1 yıl", onceki: "Önceki yıl", cumle: "Son 1 yılda", gun: 365 },
    { id: "hepsi", ad: "Tümü", tabela: "Baştan beri", cumle: "Baştan beri", gun: 0 }
  ];

  var IL = {
    Istanbul: "İstanbul", Izmir: "İzmir", Eskisehir: "Eskişehir", Diyarbakir: "Diyarbakır", Mugla: "Muğla",
    Balikesir: "Balıkesir", Canakkale: "Çanakkale", Tekirdag: "Tekirdağ", Sanliurfa: "Şanlıurfa", Kutahya: "Kütahya",
    Kirklareli: "Kırklareli", Duzce: "Düzce", Usak: "Uşak", Aydin: "Aydın", Elazig: "Elazığ", Adiyaman: "Adıyaman"
  };
  var KAMPANYA = { "cv": "Başvurularda kullandığın CV", "cv-site": "Siteden indirilen CV" };

  /* ---------- küçük yardımcılar ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, sinif, metin) {
    var e = document.createElement(tag);
    if (sinif) e.className = sinif;
    if (metin !== undefined) e.textContent = metin;
    return e;
  }
  function koy(kutu, cocuklar) { kutu.replaceChildren.apply(kutu, cocuklar); }
  function sayi(n) { return n.toLocaleString("tr-TR"); }
  function gunEkle(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function anahtarGun(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function bicim(d, secenek) { return d.toLocaleDateString("tr-TR", secenek); }
  function bekle(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function oku(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function yaz(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- durum ---------- */
  var anahtar = oku(ANAHTAR);
  var secili = DONEMLER.find(function (d) { return d.id === oku(DONEM); }) || DONEMLER[1];
  var gercek = null;
  try { gercek = JSON.parse(oku(VERI)); if (!gercek || gercek.s !== 1) gercek = null; } catch (e) { gercek = null; }
  var ornekVeri = null;
  var ornek = false;
  var sira = 0;
  var cizilen = "";

  function veri() { return ornek ? ornekVeri : gercek; }
  function ilkGun() { return ornek ? gunEkle(new Date(), -400) : ILK_GUN; }

  /* ---------- sunucu ---------- */
  /* API saniyede en fazla 4 isteğe izin veriyor: dördü birden gider, sonrakiler sırasını bekler. */
  var gidenler = [];
  async function siraAl() {
    for (;;) {
      var simdi = Date.now();
      gidenler = gidenler.filter(function (t) { return simdi - t < 1050; });
      if (gidenler.length < 4) { gidenler.push(simdi); return; }
      await bekle(gidenler[0] + 1055 - simdi);
    }
  }
  async function getir(yol, bas, son, sayfalar) {
    var adres = API + yol + "?limit=100&start=" + encodeURIComponent(bas.toISOString()) + "&end=" + encodeURIComponent(son.toISOString()) +
      (sayfalar && sayfalar.length ? "&include_paths=" + sayfalar.join(",") : "");
    for (var deneme = 0; deneme < 4; deneme++) {
      await siraAl();
      var r;
      try {
        r = await fetch(adres, { headers: { "Authorization": "Bearer " + anahtar, "Content-Type": "application/json" }, cache: "no-store" });
      } catch (e) {
        if (deneme < 3) { await bekle(1200); continue; }
        throw new Error("baglanti");
      }
      if (r.status === 429) { await bekle(1200); continue; }
      if (r.status === 401 || r.status === 403) throw new Error("anahtar");
      if (!r.ok) throw new Error("sunucu");
      return r.json();
    }
    throw new Error("baglanti");
  }

  function gunSonu(d) { return new Date(gunEkle(d, 1).getTime() - 1000); }

  /* Tek istekle baştan beri olan bütün günler gelir. Dönemler ve önceki dönemler cihazda hesaplanır. */
  async function gunleriGetir() {
    var h = await getir("hits", ILK_GUN, gunSonu(new Date()));
    var y = { s: 1, z: Date.now(), gunler: {}, tik: {}, sayfalar: [], ozel: (gercek && gercek.ozel) || {} };
    (h.hits || []).forEach(function (x) {
      if (x.event && x.path === TEST) return;
      if (!x.event && x.path_id) y.sayfalar.push(x.path_id);
      (x.stats || []).forEach(function (s) {
        var saat = s.hourly || [];
        var n = s.daily || saat.reduce(function (a, b) { return a + b; }, 0);
        if (!n) return;
        if (x.event) {
          var t = y.tik[x.path] || (y.tik[x.path] = {});
          t[s.day] = (t[s.day] || 0) + n;
          return;
        }
        var g = y.gunler[s.day] || (y.gunler[s.day] = { n: 0, s: new Array(24).fill(0) });
        g.n += n;
        saat.forEach(function (v, i) { g.s[i] += v; });
      });
    });
    gercek = y;
  }

  async function ayrintiGetir(d, zorla) {
    var a = aralik(d);
    var k = anahtarGun(a.bas) + "_" + anahtarGun(a.son);
    function taze(o) { return o && o.k === k && Date.now() - o.z < TAZE; }
    if (!zorla) {
      if (taze(gercek.ozel[d.id])) return;
      var es = Object.keys(gercek.ozel).map(function (i) { return gercek.ozel[i]; }).find(taze);
      if (es) { gercek.ozel[d.id] = es; return; }
    }
    var o = { k: k, z: Date.now(), ref: [], ulke: [], il: [], cihaz: [], kampanya: [] };
    if (hesapla(a.bas, a.son).ziyaret) {
      var isler = { ref: "toprefs", ulke: "locations", il: "locations/TR", cihaz: "sizes", kampanya: "campaigns" };
      await Promise.all(Object.keys(isler).map(async function (i) {
        try {
          var v = await getir(isler[i], a.bas, a.son, gercek.sayfalar);
          o[i] = (v.stats || []).map(function (s) { return [s.id || "", s.name || "", s.count]; });
        } catch (e) {
          if (e.message === "anahtar") throw e;
          if (gercek.ozel[d.id]) o[i] = gercek.ozel[d.id][i];
        }
      }));
    }
    gercek.ozel[d.id] = o;
  }

  /* ---------- hesap ---------- */
  function aralik(d) {
    var b = new Date();
    var bugun = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    var bas = d.gun ? gunEkle(bugun, 1 - d.gun) : ilkGun();
    var ilk = ilkGun();
    return { istenen: bas, bas: bas < ilk ? ilk : bas, son: gunSonu(bugun), bugun: bugun };
  }
  function hesapla(bas, son) {
    var v = veri();
    var t = { ziyaret: 0, saatler: new Array(24).fill(0), tik: {} };
    if (!v) return t;
    var b = anahtarGun(bas), s = anahtarGun(son);
    Object.keys(v.gunler).forEach(function (g) {
      if (g < b || g > s) return;
      t.ziyaret += v.gunler[g].n;
      v.gunler[g].s.forEach(function (n, i) { t.saatler[i] += n; });
    });
    Object.keys(v.tik).forEach(function (p) {
      var n = 0;
      Object.keys(v.tik[p]).forEach(function (g) { if (g >= b && g <= s) n += v.tik[p][g]; });
      if (n) t.tik[p] = n;
    });
    return t;
  }
  function tikSay(t, desen) {
    return Object.keys(t.tik).reduce(function (n, k) { return n + (desen.test(k) ? t.tik[k] : 0); }, 0);
  }

  function gunDilimleri(d, a) {
    var v = veri();
    var liste = [];
    var bas = d.gun ? a.istenen : a.bas;
    var gun = Math.round((gunEkle(a.bugun, 1) - bas) / 864e5);
    var aylik = gun > 180;
    var adim = gun > 45 ? 7 : 1;
    var imlec = bas;
    while (imlec <= a.bugun) {
      var sonraki = aylik ? new Date(imlec.getFullYear(), imlec.getMonth() + 1, 1) : gunEkle(imlec, adim);
      var n = 0;
      for (var g = imlec; g < sonraki && g <= a.bugun; g = gunEkle(g, 1)) {
        var x = v && v.gunler[anahtarGun(g)];
        if (x) n += x.n;
      }
      liste.push({
        ad: aylik ? bicim(imlec, { month: "long", year: "numeric" })
          : adim === 7 ? bicim(imlec, { day: "numeric", month: "long" }) + " haftası"
          : bicim(imlec, { day: "numeric", month: "long", weekday: "long" }),
        etiket: aylik ? bicim(imlec, { month: "short" }) : gun === 7 ? bicim(imlec, { weekday: "short" }) : bicim(imlec, { day: "numeric", month: "short" }),
        v: n
      });
      imlec = sonraki;
    }
    var her = Math.ceil(liste.length / 7);
    if (gun !== 7) her = Math.ceil(liste.length / 5);
    liste.forEach(function (x, i) { if ((liste.length - 1 - i) % her) x.etiket = ""; });
    return liste;
  }
  function saatDilimleri(t) {
    return t.saatler.map(function (n, h) {
      var s = String(h).padStart(2, "0") + ":00";
      return { ad: "Saat " + s, etiket: h % 6 === 0 ? s : "", v: n };
    });
  }

  /* ---------- çizim ---------- */
  function sutunCiz(id, liste, tablo) {
    var enCok = Math.max.apply(null, liste.map(function (x) { return x.v; }));
    var ic = el("div", "cizim-ic" + (liste.length > 12 ? " sik" : ""));
    var alan = el("div", "sutunlar");
    alan.tabIndex = 0;
    alan.setAttribute("role", "img");
    alan.setAttribute("aria-label", liste.filter(function (x) { return x.v; }).map(function (x) { return x.ad + ": " + x.v; }).join(", ") || "Henüz ziyaret yok");
    var isaret = false;
    var sutunlar = liste.map(function (x) {
      var s = el("div", "sutun");
      if (x.v) {
        var i = el("i");
        var boy = Math.max((x.v / enCok) * 100, 2);
        i.style.height = boy + "%";
        s.append(i);
        if (x.v === enCok && !isaret) {
          isaret = true;
          s.classList.add("en");
          var b = el("b", "", sayi(x.v));
          b.style.bottom = boy + "%";
          s.append(b);
        }
      }
      if (x.etiket) s.append(el("em", "", x.etiket));
      alan.append(s);
      return s;
    });
    var ipucu = el("div", "ipucu");
    ipucu.hidden = true;
    var acik = -1;
    function goster(n) {
      if (acik >= 0) sutunlar[acik].classList.remove("secili");
      acik = n;
      ipucu.hidden = n < 0;
      if (n < 0) return;
      sutunlar[n].classList.add("secili");
      ipucu.replaceChildren(el("strong", "", sayi(liste[n].v)), document.createTextNode(liste[n].ad));
      var orta = sutunlar[n].offsetLeft + sutunlar[n].offsetWidth / 2;
      var yari = ipucu.offsetWidth / 2;
      ipucu.style.left = Math.min(Math.max(orta, yari), alan.offsetWidth - yari) + "px";
    }
    function konum(e) {
      var k = alan.getBoundingClientRect();
      goster(Math.min(liste.length - 1, Math.max(0, Math.floor(((e.clientX - k.left) / k.width) * liste.length))));
    }
    alan.addEventListener("pointermove", konum);
    alan.addEventListener("pointerdown", konum);
    alan.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") goster(-1); });
    alan.addEventListener("blur", function () { goster(-1); });
    alan.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") goster(Math.min(liste.length - 1, acik + 1));
      else if (e.key === "ArrowLeft") goster(acik < 0 ? liste.length - 1 : Math.max(0, acik - 1));
      else return;
      e.preventDefault();
    });
    ic.append(alan, el("div", "taban"), ipucu);
    koy($(id), [ic]);
    if (tablo) koy($(tablo), liste.map(function (x) {
      var tr = el("tr");
      tr.append(el("td", "", x.ad), el("td", "", sayi(x.v)));
      return tr;
    }));
  }

  function yuzde(n, hepsi) {
    var p = (n / hepsi) * 100;
    return p > 0 && p < 1 ? "%1'den az" : "%" + Math.round(p);
  }
  function degerler(n, hepsi) {
    var d = el("span", "deger");
    d.append(el("b", "", yuzde(n, hepsi)), el("span", "", sayi(n)));
    return d;
  }
  function birlestir(cift) {
    var t = {};
    cift.forEach(function (c) { if (c[1]) t[c[0]] = (t[c[0]] || 0) + c[1]; });
    return Object.keys(t).map(function (k) { return [k, t[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function toplami(l) { return l.reduce(function (n, c) { return n + c[1]; }, 0); }

  function listele(id, cift, bos) {
    var l = birlestir(cift);
    if (!l.length) { koy($(id), [el("p", "bos", bos)]); return; }
    var hepsi = toplami(l);
    koy($(id), l.slice(0, 10).map(function (c) {
      var s = el("div", "satir");
      s.style.setProperty("--oran", (c[1] / l[0][1]) * 100 + "%");
      s.append(el("span", "", c[0]), degerler(c[1], hepsi));
      return s;
    }));
  }

  /* Renk isme bağlı, sıraya değil: LinkedIn her dönemde sarı kalır. */
  var RENKLER = ["#ffd21f", "#8fd0ff", "#0e2340", "#ffffff", "#ff9d6b"];
  var GRI = { "Diğer": "#5f9074", "Bilinmiyor": "#a9c4b3", "Doğrudan ya da bilinmiyor": "#a9c4b3" };
  var SABIT = {
    "h-ref": ["LinkedIn", "Google", "GitHub", "Kariyer.net"],
    "h-ulke": ["Türkiye", "Almanya", "Amerika Birleşik Devletleri", "Hollanda", "Birleşik Krallık"],
    "h-cihaz": ["Telefon", "Bilgisayar", "Tablet"]
  };
  function renkle(id, adlar) {
    var bos = RENKLER.slice(), renk = {};
    adlar.forEach(function (a) {
      if (GRI[a]) { renk[a] = GRI[a]; return; }
      var i = SABIT[id].indexOf(a);
      if (i >= 0) { renk[a] = RENKLER[i]; bos = bos.filter(function (r) { return r !== RENKLER[i]; }); }
    });
    adlar.forEach(function (a) { if (!renk[a]) renk[a] = bos.shift() || GRI["Diğer"]; });
    return renk;
  }
  function svgEl(tag, nitelik) {
    var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(nitelik).forEach(function (k) { e.setAttribute(k, nitelik[k]); });
    return e;
  }

  function halka(id, cift, bos) {
    var sirali = birlestir(cift);
    var satir = el("div", "halka-satir");
    var sar = el("div", "halka");
    var svg = svgEl("svg", { viewBox: "0 0 120 120", role: "img" });
    var orta = el("div", "halka-orta");
    sar.append(svg, orta);
    satir.append(sar);
    if (!sirali.length) {
      svg.setAttribute("aria-hidden", "true");
      svg.append(svgEl("circle", { cx: 60, cy: 60, r: 49, fill: "none", stroke: "rgba(0,0,0,0.18)", "stroke-width": 20 }));
      koy($(id), [satir, el("p", "bos", bos)]);
      return;
    }
    var hepsi = toplami(sirali);
    var ilk = sirali.length > 5 ? sirali.slice(0, 4) : sirali;
    var kalan = sirali.slice(ilk.length);
    var dilim = ilk.slice();
    if (kalan.length) dilim.push(["Diğer", toplami(kalan)]);
    var renk = renkle(id, dilim.map(function (d) { return d[0]; }));
    svg.setAttribute("aria-label", dilim.map(function (d) { return d[0] + " " + yuzde(d[1], hepsi); }).join(", "));
    var C = 2 * Math.PI * 49, bosluk = dilim.length > 1 ? 2.5 : 0, yol = 0;
    var parcalar = dilim.map(function (d) {
      var uzun = (d[1] / hepsi) * C;
      var p = svgEl("circle", {
        cx: 60, cy: 60, r: 49, fill: "none", stroke: renk[d[0]], "stroke-width": 20,
        "stroke-dasharray": Math.max(uzun - bosluk, 1) + " " + C, "stroke-dashoffset": -yol, transform: "rotate(-90 60 60)"
      });
      yol += uzun;
      svg.append(p);
      return p;
    });
    var liste = el("ul", "aciklama");
    var satirlar = dilim.map(function (d) {
      var li = el("li"), r = el("i");
      r.style.background = renk[d[0]];
      li.append(r, el("span", "ad", d[0]), degerler(d[1], hepsi));
      liste.append(li);
      return li;
    });
    function sec(n) {
      parcalar.forEach(function (p, i) { p.setAttribute("opacity", n < 0 || n === i ? 1 : 0.3); });
      satirlar.forEach(function (s, i) { s.classList.toggle("secili", n === i); });
      orta.replaceChildren(el("strong", "", n < 0 ? sayi(hepsi) : yuzde(dilim[n][1], hepsi)), el("span", "", n < 0 ? "ziyaret" : dilim[n][0]));
    }
    parcalar.concat(satirlar).forEach(function (e, i) {
      var n = i % dilim.length;
      e.addEventListener("pointerenter", function () { sec(n); });
      e.addEventListener("pointerdown", function () { sec(n); });
      e.addEventListener("pointerleave", function (o) { if (o.pointerType === "mouse") sec(-1); });
    });
    sec(-1);
    var hepsiKutu = [satir, liste];
    if (kalan.length) {
      var ayrinti = el("details", "tablo"), alt = el("ul", "aciklama");
      kalan.slice(0, 20).forEach(function (d) {
        var li = el("li");
        li.append(el("span", "ad", d[0]), degerler(d[1], hepsi));
        alt.append(li);
      });
      ayrinti.append(el("summary", "", "Diğerinin içindekiler"), alt);
      hepsiKutu.push(ayrinti);
    }
    koy($(id), hepsiKutu);
  }

  /* ---------- adlar ---------- */
  function tikAdi(p) {
    if (/^cv-indir/.test(p)) return "CV indirme";
    if (/^mail/.test(p)) return "Mail adresi";
    return { "linkedin": "LinkedIn", "github": "GitHub profili", "github-futbol": "GitHub, futbol oyunu", "github-video": "GitHub, video hattı", "github-karakter": "GitHub, 3D karakterler", "github-n11": "GitHub, n11 projesi" }[p] || p;
  }
  function refAdi(s) {
    var n = s[1];
    if (!n || /unknown/i.test(n)) return "Doğrudan ya da bilinmiyor";
    if (/linkedin|lnkd\.in/i.test(n)) return "LinkedIn";
    if (/github/i.test(n)) return "GitHub";
    if (/google/i.test(n)) return "Google";
    if (/kariyer\.net/i.test(n)) return "Kariyer.net";
    return n.replace(/^www\./, "");
  }
  var ulkeler;
  try { ulkeler = new Intl.DisplayNames(["tr"], { type: "region" }); } catch (e) {}
  function ulkeAdi(s) {
    try { if (ulkeler && /^[A-Z]{2}$/.test(s[0])) return ulkeler.of(s[0]); } catch (e) {}
    return s[1] && !/unknown/i.test(s[1]) ? s[1] : "Bilinmiyor";
  }
  function ilAdi(s) { return s[1] && !/unknown/i.test(s[1]) ? IL[s[1]] || s[1] : "Bilinmiyor"; }
  function cihazAdi(s) {
    var k = (s[0] + " " + s[1]).toLowerCase();
    if (/phone/.test(k)) return "Telefon";
    if (/tablet/.test(k)) return "Tablet";
    if (/desktop|computer|monitor/.test(k)) return "Bilgisayar";
    return "Bilinmiyor";
  }
  function ciftler(l, ad) { return (l || []).map(function (s) { return [ad(s), s[2]]; }); }

  /* ---------- ekran ---------- */
  function skorCiz(d, simdi, onceki, hazir) {
    function taraf(sinif, ust, n) {
      var t = el("div", "taraf " + sinif);
      t.append(el("span", "", ust), el("b", "", hazir ? sayi(n) : "-"));
      return t;
    }
    var uzun = Math.max(sayi(simdi).length, onceki === null ? 0 : sayi(onceki).length) > (onceki === null ? 4 : 2) ? "uzun" : "";
    var parca = [taraf(uzun, d.tabela, simdi)];
    if (onceki !== null) parca.push(el("div", "iki", ":"), taraf("konuk " + uzun, d.onceki, onceki));
    koy($("skor"), parca);
    $("skor-alt").textContent = "ziyaret";
  }

  function ciz() {
    var v = veri(), d = secili, a = aralik(d);
    var ay = v && v.ozel[d.id];
    var imza = JSON.stringify([ornek, d.id, anahtarGun(a.son), v && [v.gunler, v.tik], ay && [ay.ref, ay.ulke, ay.il, ay.cihaz, ay.kampanya]]);
    if (imza === cizilen) return;
    cizilen = imza;

    var t = hesapla(a.bas, a.son);
    var oBas = d.gun ? gunEkle(a.istenen, -d.gun) : null;
    var o = v && oBas && oBas >= ilkGun() ? hesapla(oBas, gunEkle(a.istenen, -1)) : null;
    skorCiz(d, t.ziyaret, o ? o.ziyaret : null, !!v);
    $("ozet").textContent = v ? d.cumle + " " + sayi(t.ziyaret) + " ziyaret" + (o ? ", önceki dönemde " + sayi(o.ziyaret) : "") : "Site paneli yükleniyor";

    koy($("eylemler"), [["CV indirme", /^cv-indir/], ["mail tıklaması", /^mail/], ["LinkedIn ve GitHub", /^(linkedin|github)/]].map(function (e) {
      var n = tikSay(t, e[1]), k = el("div");
      k.append(el("b", "", v ? sayi(n) : "-"), el("span", "", e[0]));
      if (o) k.append(el("small", "", "önceki " + sayi(tikSay(o, e[1]))));
      else if (t.ziyaret >= 20 && n) k.append(el("small", "", "100'de " + sayi(Math.round((n / t.ziyaret) * 100))));
      return k;
    }));

    var saatlik = saatDilimleri(t);
    sutunCiz("grafik", d.id === "bugun" ? saatlik : gunDilimleri(d, a), "tablo");
    $("saat-bolumu").hidden = d.id === "bugun" || !t.ziyaret;
    if (!$("saat-bolumu").hidden) sutunCiz("saat", saatlik);

    var yok = ay ? "Henüz veri yok." : v && t.ziyaret ? "Yükleniyor" : "Henüz veri yok.";
    ay = ay || {};
    halka("h-ref", ciftler(ay.ref, refAdi), yok);
    halka("h-ulke", ciftler(ay.ulke, ulkeAdi), yok);
    halka("h-cihaz", ciftler(ay.cihaz, cihazAdi), yok);
    listele("l-tik", Object.keys(t.tik).map(function (k) { return [tikAdi(k), t.tik[k]]; }), "Henüz tıklama yok.");
    listele("l-il", ciftler(ay.il, ilAdi), yok);
    listele("l-kampanya", ciftler((ay.kampanya || []).filter(function (s) { return s[1] !== TEST; }), function (s) { return KAMPANYA[s[1]] || s[1]; }),
      "CV'ndeki linkten gelen olursa burada görünür.");

    $("ornek-satiri").hidden = !v || (!ornek && t.ziyaret >= 10);
    $("ornek-etiket").hidden = !ornek;
    $("ornek").textContent = ornek ? "Gerçek verilere dön" : "Örnek veriyle göster";
  }

  function durumYaz(metin) {
    $("durum").textContent = metin || (ornek
      ? "Bu ekrandaki sayılar uydurma, yalnızca görünümü göstermek için."
      : gercek ? "Son güncelleme " + new Date(gercek.z).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) + ". Sayım 30 Aralık 2026'da başladı." : "");
  }

  function donemDugmeleri() {
    koy($("donemler"), DONEMLER.map(function (d) {
      var b = el("button", "", d.ad);
      b.type = "button";
      b.setAttribute("aria-pressed", String(d === secili));
      b.addEventListener("click", function () { secili = d; yaz(DONEM, d.id); donemDugmeleri(); ciz(); if (!ornek) yukle(false); });
      return b;
    }));
    var s = $("donemler").querySelector("[aria-pressed=true]");
    $("donemler").scrollLeft = s.offsetLeft - $("donemler").offsetWidth / 2;
  }

  /* Önce eldeki son veri çizilir, yenisi arkada gelir. Ekran hiçbir zaman soluklaşmaz. */
  async function yukle(zorla) {
    var no = ++sira;
    ciz();
    durumYaz();
    if (ornek) return;
    $("yenile").textContent = "Yenileniyor";
    try {
      if (zorla || !gercek || Date.now() - gercek.z > 60000) {
        await gunleriGetir();
        if (no !== sira) return;
        ciz();
      }
      await ayrintiGetir(secili, zorla);
      yaz(VERI, JSON.stringify(gercek));
      if (no !== sira) return;
      ciz();
      durumYaz();
      $("yenile").textContent = "Yenile";
      /* Diğer dönemler de hazır dursun ki geçişler anında olsun. */
      for (var i = 0; i < DONEMLER.length; i++) {
        await ayrintiGetir(DONEMLER[i], false);
        if (no !== sira) return;
      }
      yaz(VERI, JSON.stringify(gercek));
    } catch (e) {
      if (no !== sira) return;
      if (e.message === "anahtar") {
        yaz(ANAHTAR, null);
        anahtar = null;
        girisGoster("Bu anahtar kabul edilmedi. Read statistics izni olan bir anahtar yapıştır.");
        return;
      }
      durumYaz("Yeni sayılar alınamadı" + (gercek ? ", son bilinenler gösteriliyor" : "") + ". İnternetini kontrol edip Yenile'ye bas. Reklam engelleyici goatcounter.com adresini engelliyor olabilir.");
    } finally {
      if (no === sira) $("yenile").textContent = "Yenile";
    }
  }

  function cihazimYaz() {
    var disarida = oku(SAYMA) === "t";
    $("cihazim-durum").textContent = disarida
      ? "Bu tarayıcı sayılmıyor. Siteye istediğin kadar girebilirsin, sayılara karışmaz."
      : "Bu tarayıcı sayılıyor. Kendi girişlerin de ziyaret olarak görünür.";
    $("cihazim-dugme").textContent = disarida ? "Bu tarayıcıyı say" : "Bu tarayıcıyı sayma";
  }

  /* Site yeniyken dolu halini göstermek için uydurma sayılar. Sunucuya gitmez. */
  function ornekUret() {
    var v = { s: 1, z: Date.now(), gunler: {}, tik: {}, sayfalar: [], ozel: {} };
    var bugun = new Date();
    var oranlar = { "cv-indir-giris": 0.11, "mail-iletisim": 0.04, "linkedin": 0.09, "github": 0.05, "github-futbol": 0.07, "github-video": 0.04 };
    Object.keys(oranlar).forEach(function (p) { v.tik[p] = {}; });
    for (var i = 400; i >= 0; i--) {
      var g = gunEkle(bugun, -i), k = anahtarGun(g), s = new Array(24).fill(0), n = 0;
      for (var h = 0; h < 24; h++) {
        var a = h < 8 ? 0.05 : h < 12 ? 0.8 : h < 14 ? 0.55 : h < 18 ? 1 : h < 23 ? 0.7 : 0.2;
        var rast = ((g.getDate() * 73 + h * 131 + g.getMonth() * 57 + g.getDay() * 29) % 97) / 97;
        s[h] = Math.floor(a * rast * (g.getDay() % 6 ? 2.6 : 1.7) * (1.25 - i / 500));
        n += s[h];
      }
      v.gunler[k] = { n: n, s: s };
      Object.keys(oranlar).forEach(function (p, j) {
        var x = Math.floor(n * oranlar[p] + ((g.getDate() * 37 + j * 53) % 89) / 89);
        if (x) v.tik[p][k] = x;
      });
    }
    ornekVeri = v;
    var pay = {
      ref: [["", "linkedin.com", 46], ["", "", 21], ["", "google.com", 14], ["", "github.com", 11], ["", "kariyer.net", 5], ["", "bing.com", 2], ["", "t.co", 1]],
      ulke: [["TR", "", 78], ["DE", "", 9], ["US", "", 6], ["NL", "", 4], ["GB", "", 3]],
      il: [["", "Istanbul", 52], ["", "Kocaeli", 11], ["", "Ankara", 8], ["", "Izmir", 5], ["", "Bursa", 2]],
      cihaz: [["phone", "", 58], ["desktop", "", 39], ["tablet", "", 3]],
      kampanya: [["", "cv", 12], ["", "cv-site", 5]]
    };
    DONEMLER.forEach(function (d) {
      var ar = aralik(d), top = hesapla(ar.bas, ar.son).ziyaret, o = {};
      Object.keys(pay).forEach(function (p) {
        o[p] = pay[p].map(function (x) { return [x[0], x[1], Math.round((x[2] * top) / 100)]; });
        var hedef = Math.round((top * pay[p].reduce(function (n, x) { return n + x[2]; }, 0)) / 100);
        o[p][0][2] += hedef - o[p].reduce(function (n, x) { return n + x[2]; }, 0);
      });
      v.ozel[d.id] = o;
    });
  }

  function girisGoster(hata) {
    $("panel").hidden = true;
    $("giris").hidden = false;
    $("giris-hata").textContent = hata || "";
  }
  function panelGoster() {
    $("giris").hidden = true;
    $("panel").hidden = false;
    if (oku(SAY_IZNI) !== "evet") yaz(SAYMA, "t");
    cihazimYaz();
    donemDugmeleri();
    yukle(false);
  }

  $("anahtar-formu").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("anahtar").value.trim();
    if (!v) return;
    anahtar = v;
    yaz(ANAHTAR, v);
    $("anahtar").value = "";
    panelGoster();
  });
  $("yenile").addEventListener("click", function () { yukle(true); });
  $("ornek").addEventListener("click", function () {
    ornek = !ornek;
    if (ornek) ornekUret();
    yukle(false);
  });
  $("cihazim-dugme").addEventListener("click", function () {
    var disarida = oku(SAYMA) === "t";
    yaz(SAYMA, disarida ? null : "t");
    yaz(SAY_IZNI, disarida ? "evet" : null);
    cihazimYaz();
  });
  $("cikis").addEventListener("click", function () {
    sira++;
    ornek = false;
    [ANAHTAR, VERI].forEach(function (k) { yaz(k, null); });
    anahtar = null;
    gercek = null;
    cizilen = "";
    girisGoster();
  });
  /* Panel arka plandan geri açılınca sayılar kendiliğinden tazelensin. */
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && anahtar && !ornek && gercek && Date.now() - gercek.z > TAZE) yukle(false);
  });

  if (anahtar) panelGoster(); else girisGoster();
})();
