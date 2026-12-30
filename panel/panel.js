/* © 2026 Mehmet Emin Güvercin, meguvercin.com. All rights reserved. See LICENSE. */
(function () {
  "use strict";

  var API = "https://meguvercin.goatcounter.com/api/v0/stats/";
  var ANAHTAR = "panel-anahtar";
  var DONEM = "panel-donem";
  var ILK_GUN = new Date(2026, 11, 30);
  var TEST = "kurulum-testi";
  var SAYMA = "skipgc"; /* GoatCounter bu değer "t" iken tarayıcıyı saymaz */
  var SAY_IZNI = "panel-beni-say";

  var DONEMLER = [
    { id: "bugun", ad: "Bugün", cumle: "Bugün", gun: 1 },
    { id: "7", ad: "7 gün", cumle: "Son 7 günde", gun: 7 },
    { id: "30", ad: "30 gün", cumle: "Son 30 günde", gun: 30 },
    { id: "90", ad: "90 gün", cumle: "Son 90 günde", gun: 90 },
    { id: "365", ad: "1 yıl", cumle: "Son 1 yılda", gun: 365 },
    { id: "hepsi", ad: "Tümü", cumle: "Baştan beri", gun: 0 }
  ];

  var IL = {
    Istanbul: "İstanbul", Izmir: "İzmir", Eskisehir: "Eskişehir", Diyarbakir: "Diyarbakır", Mugla: "Muğla",
    Balikesir: "Balıkesir", Canakkale: "Çanakkale", Tekirdag: "Tekirdağ", Sanliurfa: "Şanlıurfa", Kutahya: "Kütahya",
    Kirklareli: "Kırklareli", Duzce: "Düzce", Usak: "Uşak", Aydin: "Aydın", Elazig: "Elazığ", Adiyaman: "Adıyaman"
  };

  var KAMPANYA = {
    "cv": "Başvurularda kullandığın CV",
    "cv-site": "Siteden indirilen CV"
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, sinif, metin) {
    var e = document.createElement(tag);
    if (sinif) e.className = sinif;
    if (metin !== undefined) e.textContent = metin;
    return e;
  }
  function sayi(n) { return n.toLocaleString("tr-TR"); }
  function gunEkle(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function anahtarGun(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function bicim(d, secenek) { return d.toLocaleDateString("tr-TR", secenek); }
  function oku(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function yaz(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  var anahtar = oku(ANAHTAR);
  var secili = DONEMLER.find(function (d) { return d.id === oku(DONEM); }) || DONEMLER[1];
  var sira = 0;
  var sonIstek = 0;
  var ornek = false;

  /* API saniyede en fazla 4 isteğe izin veriyor, istekler sırayla gidiyor. */
  async function getir(yol, bas, son, sayfalar) {
    if (ornek) return ornekVeri(yol, bas, son);
    for (var deneme = 0; deneme < 4; deneme++) {
      var bekle = sonIstek + 280 - Date.now();
      if (bekle > 0) await new Promise(function (r) { setTimeout(r, bekle); });
      sonIstek = Date.now();
      var r;
      try {
        r = await fetch(API + yol + "?limit=100&start=" + encodeURIComponent(bas.toISOString()) + "&end=" + encodeURIComponent(son.toISOString()) + (sayfalar && sayfalar.length ? "&include_paths=" + sayfalar.join(",") : ""), {
          headers: { "Authorization": "Bearer " + anahtar, "Content-Type": "application/json" },
          cache: "no-store"
        });
      } catch (e) {
        if (deneme < 3) { await new Promise(function (c) { setTimeout(c, 1200); }); continue; }
        throw new Error("baglanti");
      }
      if (r.status === 429) { await new Promise(function (c) { setTimeout(c, 1200); }); continue; }
      if (r.status === 401 || r.status === 403) throw new Error("anahtar");
      if (!r.ok) throw new Error("sunucu");
      return r.json();
    }
    throw new Error("baglanti");
  }

  function aralik(d) {
    var simdi = new Date();
    var bugun = new Date(simdi.getFullYear(), simdi.getMonth(), simdi.getDate());
    var yarin = gunEkle(bugun, 1);
    var bas = d.gun ? gunEkle(bugun, 1 - d.gun) : ILK_GUN;
    return { bas: bas, son: new Date(yarin.getTime() - 1000), gun: Math.round((yarin - bas) / 864e5) };
  }

  function gunluk(s) {
    return s.daily || (s.hourly || []).reduce(function (a, b) { return a + b; }, 0);
  }

  function topla(hits) {
    var t = { ziyaret: 0, gunler: {}, saatler: new Array(24).fill(0), tik: {}, sayfalar: [] };
    (hits.hits || []).forEach(function (h) {
      if (h.event) {
        if (h.path !== TEST) t.tik[h.path] = (t.tik[h.path] || 0) + h.count;
        return;
      }
      t.ziyaret += h.count;
      if (h.path_id) t.sayfalar.push(h.path_id); /* halkalar yalnızca sayfaları saysın, tıklamaları değil */
      (h.stats || []).forEach(function (s) {
        t.gunler[s.day] = (t.gunler[s.day] || 0) + gunluk(s);
        (s.hourly || []).forEach(function (v, i) { t.saatler[i] += v; });
      });
    });
    return t;
  }

  function dilimler(d, a, t) {
    var liste = [];
    if (d.id === "bugun") {
      for (var h = 0; h < 24; h++) {
        var s = String(h).padStart(2, "0") + ":00";
        liste.push({ ad: "Saat " + s, etiket: h % 6 === 0 ? s : "", v: t.saatler[h] });
      }
      return liste;
    }
    var aylik = a.gun > 180;
    var adim = aylik ? 0 : a.gun > 45 ? 7 : 1;
    var imlec = a.bas;
    var bitis = new Date(a.son.getFullYear(), a.son.getMonth(), a.son.getDate());
    while (imlec <= bitis) {
      var sonraki = aylik ? new Date(imlec.getFullYear(), imlec.getMonth() + 1, 1) : gunEkle(imlec, adim);
      var toplam = 0;
      for (var g = imlec; g < sonraki && g <= bitis; g = gunEkle(g, 1)) toplam += t.gunler[anahtarGun(g)] || 0;
      var ad = aylik
        ? bicim(imlec, { month: "long", year: "numeric" })
        : adim === 7
          ? bicim(imlec, { day: "numeric", month: "long" }) + " haftası"
          : bicim(imlec, { day: "numeric", month: "long", weekday: "long" });
      var kisa = aylik ? bicim(imlec, { month: "short" }) : bicim(imlec, { day: "numeric", month: "short" });
      liste.push({ ad: ad, etiket: kisa, v: toplam });
      imlec = sonraki;
    }
    var her = Math.ceil(liste.length / 6);
    liste.forEach(function (x, i) { if ((liste.length - 1 - i) % her) x.etiket = ""; });
    return liste;
  }

  function tavan(m) {
    if (m <= 4) return 4;
    var b = Math.pow(10, Math.floor(Math.log10(m)));
    return [1, 2, 4, 6, 8, 10].map(function (k) { return k * b; }).find(function (x) { return x >= m && x % 2 === 0; }) || 10 * b;
  }

  function ciz(liste, id, tablo) {
    var kutu = $(id);
    kutu.replaceChildren();
    var ust = tavan(Math.max.apply(null, liste.map(function (x) { return x.v; })));
    var alan = el("div", "sutunlar");
    alan.tabIndex = 0;
    alan.setAttribute("role", "img");
    alan.setAttribute("aria-label", tablo ? "Ziyaret grafiği. Değerler aşağıdaki tabloda da var." : "Saatlere göre ziyaret. " + liste.filter(function (x) { return x.v; }).map(function (x) { return x.ad + ": " + x.v; }).join(", "));
    var cerceve = el("div");
    cerceve.style.cssText = "position:relative;height:100%";
    [0, ust / 2, ust].forEach(function (v) {
      var c = el("div", "izgara");
      c.style.cssText = "left:0;bottom:" + (v / ust) * 100 + "%";
      c.append(el("span", "", sayi(v)));
      cerceve.append(c);
    });
    var ipucu = el("div", "ipucu");
    ipucu.hidden = true;
    var sutunlar = liste.map(function (x) {
      var s = el("div", "sutun");
      if (x.v) {
        var i = el("i");
        i.style.height = Math.max((x.v / ust) * 100, 1.5) + "%";
        s.append(i);
      }
      if (x.etiket) s.append(el("em", "", x.etiket));
      alan.append(s);
      return s;
    });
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
    cerceve.append(alan, ipucu);
    kutu.append(cerceve);

    if (tablo) $(tablo).replaceChildren.apply($(tablo), liste.map(function (x) {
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

  /* Halka grafikler: en çok 4 dilim, gerisi "Diğer". Renk isme bağlı, sıraya değil. */
  var RENKLER = ["#008a7a", "#f2a600", "#257de0", "#ee7fac", "#6a4ce2"];
  var GRI = "#8a97a3";
  var ACIK_GRI = "#bac4cd";
  var BELIRSIZ = ["Bilinmiyor", "Doğrudan ya da bilinmiyor", "Diğer"];
  var SABIT = {
    "h-ref": ["LinkedIn", "Google", "GitHub", "Kariyer.net"],
    "h-ulke": ["Türkiye", "Amerika Birleşik Devletleri", "Almanya", "Hollanda", "Birleşik Krallık"],
    "h-cihaz": ["Telefon", "Bilgisayar", "Tablet"]
  };
  var SVG = "http://www.w3.org/2000/svg";
  function svgEl(tag, nitelik) {
    var e = document.createElementNS(SVG, tag);
    Object.keys(nitelik).forEach(function (k) { e.setAttribute(k, nitelik[k]); });
    return e;
  }

  function renkle(id, adlar) {
    var sabit = SABIT[id];
    var bos = RENKLER.slice();
    var renk = {};
    adlar.forEach(function (a) {
      if (BELIRSIZ.indexOf(a) >= 0) { renk[a] = a === "Diğer" ? ACIK_GRI : GRI; return; }
      var i = sabit.indexOf(a);
      if (i >= 0) { renk[a] = RENKLER[i]; bos = bos.filter(function (r) { return r !== RENKLER[i]; }); }
    });
    adlar.forEach(function (a) { if (!renk[a]) renk[a] = bos.shift() || GRI; });
    return renk;
  }

  function halka(id, cift, bos) {
    var kutu = $(id);
    var birlesik = {};
    cift.forEach(function (c) { if (c[1]) birlesik[c[0]] = (birlesik[c[0]] || 0) + c[1]; });
    var sirali = Object.keys(birlesik).map(function (k) { return [k, birlesik[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    if (!sirali.length) {
      var yer = el("div", "halka bos-halka");
      var bs = svgEl("svg", { viewBox: "0 0 120 120", "aria-hidden": "true" });
      bs.append(svgEl("circle", { cx: 60, cy: 60, r: 48, fill: "none", stroke: "#d5dce2", "stroke-width": 16 }));
      yer.append(bs);
      kutu.replaceChildren(yer, el("p", "bos", bos));
      return;
    }
    var hepsi = sirali.reduce(function (n, c) { return n + c[1]; }, 0);
    var ilk = sirali.length > 5 ? sirali.slice(0, 4) : sirali;
    var kalan = sirali.slice(ilk.length);
    var dilim = ilk.slice();
    if (kalan.length) dilim.push(["Diğer", kalan.reduce(function (n, c) { return n + c[1]; }, 0)]);
    var renk = renkle(id, dilim.map(function (d) { return d[0]; }));

    var sar = el("div", "halka");
    var svg = svgEl("svg", { viewBox: "0 0 120 120", role: "img", "aria-label": dilim.map(function (d) { return d[0] + " " + yuzde(d[1], hepsi); }).join(", ") });
    var orta = el("div", "halka-orta");
    var R = 48, C = 2 * Math.PI * R, bosluk = dilim.length > 1 ? 2 : 0, yol = 0;
    var parcalar = dilim.map(function (d) {
      var uzun = (d[1] / hepsi) * C;
      var p = svgEl("circle", {
        cx: 60, cy: 60, r: R, fill: "none", stroke: renk[d[0]], "stroke-width": 16,
        "stroke-dasharray": Math.max(uzun - bosluk, 0.8) + " " + C, "stroke-dashoffset": -yol, transform: "rotate(-90 60 60)"
      });
      yol += uzun;
      svg.append(p);
      return p;
    });
    var liste = el("ul", "aciklama");
    var satirlar = dilim.map(function (d) {
      var li = el("li");
      var r = el("i");
      r.style.background = renk[d[0]];
      li.append(r, el("span", "ad", d[0]), degerler(d[1], hepsi));
      liste.append(li);
      return li;
    });
    function sec(n) {
      parcalar.forEach(function (p, i) { p.setAttribute("opacity", n < 0 || n === i ? 1 : 0.28); });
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
    sar.append(svg, orta);
    kutu.replaceChildren(sar, liste);
    if (kalan.length) {
      var ayrinti = el("details", "tablo");
      ayrinti.append(el("summary", "", "Diğerinin içindekiler"));
      var alt = el("ul", "aciklama");
      kalan.slice(0, 20).forEach(function (d) {
        var li = el("li");
        li.append(el("span", "ad", d[0]), degerler(d[1], hepsi));
        alt.append(li);
      });
      ayrinti.append(alt);
      kutu.append(ayrinti);
    }
  }

  function kutula(t) {
    function say(desen) { return Object.keys(t.tik).reduce(function (n, k) { return n + (desen.test(k) ? t.tik[k] : 0); }, 0); }
    var satir = [
      ["Ziyaret", t.ziyaret, ""],
      ["CV indirme", say(/^cv-indir/)],
      ["Mail tıklaması", say(/^mail/)],
      ["LinkedIn ve GitHub", say(/^(linkedin|github)/)]
    ];
    $("kutular").replaceChildren.apply($("kutular"), satir.map(function (s, i) {
      var d = el("div");
      var not = i === 0 ? "peş peşe yenilemek sayıyı artırmaz" : t.ziyaret && s[1] ? "her 100 ziyarette " + sayi(Math.round((s[1] / t.ziyaret) * 100)) : "";
      d.append(el("dt", "", s[0]), el("dd", "", sayi(s[1])), el("dd", "not", not));
      return d;
    }));
  }

  /* Örnek veri: site yeniyken grafiklerin nasıl görüneceğini göstermek için. Sunucuya gitmez. */
  var ornekToplam = 0;
  function ornekVeri(yol, bas, son) {
    if (yol === "hits") {
      var gunler = [], tik = [["cv-indir-giris", 0.11], ["mail-iletisim", 0.03], ["linkedin", 0.09], ["github", 0.05], ["github-futbol", 0.06], ["github-video", 0.04]];
      var toplam = 0;
      for (var g = new Date(bas); g <= son; g = gunEkle(g, 1)) {
        var saat = new Array(24).fill(0), n = 0;
        for (var h = 0; h < 24; h++) {
          var agirlik = h < 8 ? 0.05 : h < 12 ? 0.8 : h < 14 ? 0.6 : h < 18 ? 1 : h < 23 ? 0.7 : 0.2;
          saat[h] = Math.floor(agirlik * (((g.getDate() * 7 + h * 13 + g.getMonth() * 5) % 10) / 4.2));
          n += saat[h];
        }
        toplam += n;
        gunler.push({ day: anahtarGun(g), daily: n, hourly: saat });
      }
      ornekToplam = toplam;
      return Promise.resolve({ hits: [{ path: "/", count: toplam, stats: gunler }].concat(tik.map(function (x) { return { path: x[0], event: true, count: Math.round(toplam * x[1]) }; })) });
    }
    var s = {
      "toprefs": [["linkedin.com", 46], ["", 21], ["google.com", 14], ["github.com", 11], ["kariyer.net", 5], ["bing.com", 2], ["t.co", 1]],
      "locations": [["TR", 78], ["DE", 9], ["US", 6], ["NL", 4], ["GB", 2], ["FR", 1]],
      "locations/TR": [["Istanbul", 52], ["Kocaeli", 11], ["Ankara", 8], ["Izmir", 5], ["Bursa", 2]],
      "sizes": [["phone", 58], ["desktop", 39], ["tablet", 3]],
      "campaigns": [["cv", 12], ["cv-site", 5]]
    }[yol] || [];
    var hedef = Math.round((ornekToplam * s.reduce(function (n, x) { return n + x[1]; }, 0)) / 100);
    var olcekli = s.map(function (x) { return { id: x[0], name: x[0], count: Math.round((x[1] * ornekToplam) / 100) }; });
    if (olcekli.length) olcekli[0].count += hedef - olcekli.reduce(function (n, x) { return n + x.count; }, 0);
    return Promise.resolve({ stats: olcekli });
  }

  function cihazimYaz() {
    var disarida = oku(SAYMA) === "t";
    $("cihazim-durum").textContent = disarida
      ? "Bu tarayıcı sayılmıyor. Siteye istediğin kadar girebilirsin, sayılara karışmaz."
      : "Bu tarayıcı sayılıyor. Kendi girişlerin de ziyaret olarak görünür.";
    $("cihazim-dugme").textContent = disarida ? "Bu tarayıcıyı say" : "Bu tarayıcıyı sayma";
  }

  function listele(id, cift, bos) {
    var birlesik = {};
    cift.forEach(function (c) { if (c[1]) birlesik[c[0]] = (birlesik[c[0]] || 0) + c[1]; });
    var sirali = Object.keys(birlesik).map(function (k) { return [k, birlesik[k]]; })
      .sort(function (a, b) { return b[1] - a[1]; }).slice(0, 10);
    var kutu = $(id);
    if (!sirali.length) { kutu.replaceChildren(el("p", "bos", bos)); return; }
    var enCok = sirali[0][1];
    var hepsi = Object.keys(birlesik).reduce(function (n, k) { return n + birlesik[k]; }, 0);
    kutu.replaceChildren.apply(kutu, sirali.map(function (c) {
      var s = el("div", "satir");
      s.style.setProperty("--oran", (c[1] / enCok) * 100 + "%");
      s.append(el("span", "", c[0]), degerler(c[1], hepsi));
      return s;
    }));
  }

  function tikAdi(p) {
    if (/^cv-indir/.test(p)) return "CV indirme";
    if (/^mail/.test(p)) return "Mail adresi";
    if (p === "linkedin") return "LinkedIn";
    if (p === "github") return "GitHub profili";
    return { "github-futbol": "GitHub, futbol oyunu", "github-video": "GitHub, video hattı", "github-karakter": "GitHub, 3D karakterler", "github-n11": "GitHub, n11 projesi" }[p] || p;
  }
  function refAdi(n) {
    if (!n || /unknown/i.test(n)) return "Doğrudan ya da bilinmiyor";
    if (/linkedin|lnkd\.in/i.test(n)) return "LinkedIn";
    if (/github/i.test(n)) return "GitHub";
    if (/google/i.test(n)) return "Google";
    if (/kariyer\.net/i.test(n)) return "Kariyer.net";
    if (/goatcounter/i.test(n)) return "GoatCounter";
    return n.replace(/^www\./, "");
  }
  var ulkeler;
  try { ulkeler = new Intl.DisplayNames(["tr"], { type: "region" }); } catch (e) {}
  function ulkeAdi(s) {
    try { if (ulkeler && /^[A-Z]{2}$/.test(s.id)) return ulkeler.of(s.id); } catch (e) {}
    return s.name && !/unknown/i.test(s.name) ? s.name : "Bilinmiyor";
  }
  function cihazAdi(s) {
    var k = ((s.id || "") + " " + (s.name || "")).toLowerCase();
    if (/phone/.test(k)) return "Telefon";
    if (/tablet/.test(k)) return "Tablet";
    if (/desktop|computer|monitor/.test(k)) return "Bilgisayar";
    return "Bilinmiyor";
  }
  function ciftler(veri, ad) { return (veri.stats || []).map(function (s) { return [ad(s), s.count]; }); }

  function donemDugmeleri() {
    $("donemler").replaceChildren.apply($("donemler"), DONEMLER.map(function (d) {
      var b = el("button", "", d.ad);
      b.type = "button";
      b.setAttribute("aria-pressed", String(d === secili));
      b.addEventListener("click", function () { secili = d; yaz(DONEM, d.id); donemDugmeleri(); yukle(); });
      return b;
    }));
    var secilen = $("donemler").querySelector("[aria-pressed=true]");
    $("donemler").scrollLeft = secilen.offsetLeft - $("donemler").offsetWidth / 2;
  }

  function farkMetni(d, simdiki, onceki) {
    var f = simdiki - onceki;
    var ne = d.id === "bugun" ? "Düne" : "Önceki " + d.ad.replace("gün", "güne").replace("yıl", "yıla");
    if (!f) return ne + " göre değişmedi.";
    return ne + " göre " + sayi(Math.abs(f)) + (f > 0 ? " fazla." : " az.");
  }

  async function yukle() {
    var no = ++sira;
    var d = secili;
    var a = aralik(d);
    $("govde").classList.add("bekle");
    $("durum").textContent = "Yükleniyor";
    try {
      var t = topla(await getir("hits", a.bas, a.son));
      if (no !== sira) return;
      var cv = Object.keys(t.tik).reduce(function (n, k) { return n + (/^cv-indir/.test(k) ? t.tik[k] : 0); }, 0);
      $("ozet").textContent = t.ziyaret
        ? d.cumle + " " + sayi(t.ziyaret) + "\u00a0ziyaret, " + (cv ? sayi(cv) + "\u00a0CV\u00a0indirme" : "CV indiren olmadı")
        : d.cumle + " ziyaret olmadı";
      $("fark").textContent = "";
      kutula(t);
      ciz(dilimler(d, a, t), "grafik", "tablo");
      $("saat-bolumu").hidden = d.id === "bugun" || !t.ziyaret;
      if (!$("saat-bolumu").hidden) ciz(dilimler(DONEMLER[0], a, t), "saat");
      $("ornek-satiri").hidden = !ornek && t.ziyaret >= 10;
      $("ornek-etiket").hidden = !ornek;
      $("ornek").textContent = ornek ? "Gerçek verilere dön" : "Örnek veriyle göster";
      if (!t.ziyaret && !ornek) $("fark").textContent = "Grafikler ilk ziyaretle dolmaya başlar.";
      listele("l-tik", Object.keys(t.tik).map(function (k) { return [tikAdi(k), t.tik[k]]; }), "Henüz tıklama yok.");

      var isler = [
        ["toprefs", function (v) { halka("h-ref", ciftler(v, function (s) { return refAdi(s.name); }), "Henüz veri yok."); }],
        ["locations", function (v) { halka("h-ulke", ciftler(v, ulkeAdi), "Henüz veri yok."); }],
        ["locations/TR", function (v) { listele("l-il", ciftler(v, function (s) { return s.name && !/unknown/i.test(s.name) ? IL[s.name] || s.name : "Bilinmiyor"; }), "Henüz veri yok."); }],
        ["sizes", function (v) { halka("h-cihaz", ciftler(v, cihazAdi), "Henüz veri yok."); }],
        ["campaigns", function (v) {
          listele("l-kampanya", (v.stats || []).filter(function (s) { return s.name !== TEST; }).map(function (s) { return [KAMPANYA[s.name] || s.name, s.count]; }),
            "CV'ndeki linkten gelen olursa burada görünür.");
        }]
      ];
      for (var i = 0; i < isler.length; i++) {
        var v;
        try { v = t.ziyaret ? await getir(isler[i][0], a.bas, a.son, t.sayfalar) : { stats: [] }; }
        catch (e) { if (e.message === "anahtar") throw e; v = { stats: [] }; }
        if (no !== sira) return;
        isler[i][1](v);
      }
      if (!ornek && d.gun && gunEkle(a.bas, -d.gun) >= ILK_GUN) {
        var o = topla(await getir("hits", gunEkle(a.bas, -d.gun), new Date(a.bas.getTime() - 1000)));
        if (no !== sira) return;
        $("fark").textContent = farkMetni(d, t.ziyaret, o.ziyaret);
      }
      $("durum").textContent = ornek ? "Bu ekrandaki sayılar uydurma, yalnızca görünümü göstermek için." : "Son güncelleme " + new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) + ". Sayım 30 Aralık 2026'da başladı.";
    } catch (e) {
      if (no !== sira) return;
      if (e.message === "anahtar") {
        yaz(ANAHTAR, null);
        anahtar = null;
        girisGoster("Bu anahtar kabul edilmedi. Read statistics izni olan bir anahtar yapıştır.");
        return;
      }
      $("ozet").textContent = "Veriler alınamadı";
      $("durum").textContent = "İnternetini kontrol edip Yenile'ye bas. Reklam engelleyici goatcounter.com adresini engelliyor olabilir.";
    } finally {
      if (no === sira) $("govde").classList.remove("bekle");
    }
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
    yukle();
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
  $("yenile").addEventListener("click", yukle);
  $("ornek").addEventListener("click", function () { ornek = !ornek; yukle(); });
  $("cihazim-dugme").addEventListener("click", function () {
    var disarida = oku(SAYMA) === "t";
    yaz(SAYMA, disarida ? null : "t");
    yaz(SAY_IZNI, disarida ? "evet" : null);
    cihazimYaz();
  });
  $("cikis").addEventListener("click", function () { sira++; ornek = false; yaz(ANAHTAR, null); anahtar = null; girisGoster(); });

  if (anahtar) panelGoster(); else girisGoster();
})();
