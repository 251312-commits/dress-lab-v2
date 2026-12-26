/* Original scenery for the camera and the nine short epilogues.
   All stages use an 800 × 1000 design grid. Actors are transparent rig renders. */
(() => {
  "use strict";
  function surface(w = 800, h = 1000) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  function paint(canvas) {
    const c = canvas.getContext("2d");
    c.setTransform(canvas.width / 800, 0, 0, canvas.height / 1000, 0, 0);
    c.imageSmoothingQuality = "high";
    function box(x,y,w,h,color,r=0) {
      c.fillStyle = color;
      c.beginPath();
      if (r) c.roundRect(x,y,w,h,r);
      else c.rect(x,y,w,h);
      c.fill();
    }
    function oval(x,y,rx,ry,color) {
      c.fillStyle = color;
      c.beginPath(); c.ellipse(x,y,rx,ry,0,0,2*Math.PI); c.fill();
    }
    function path(points, color, width=0) {
      c.beginPath();
      for (let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
      if (width) {
        c.lineWidth = width; c.strokeStyle = color; c.stroke();
      } else { c.closePath(); c.fillStyle = color; c.fill(); }
    }
    function gradient(top, bottom, y=0, end=1000) {
      const fill = c.createLinearGradient(0,y,0,end);
      fill.addColorStop(0,top); fill.addColorStop(1,bottom);
      return fill;
    }
    function sparkle(x,y,r,fill="#fff8d8") {
      path([x,y-r,x+r*.22,y-r*.22,x+r*.74,y,x+r*.22,y+r*.22,
        x,y+r,x-r*.22,y+r*.22,x-r*.74,y,x-r*.22,y-r*.22],fill);
    }
    function actor(img,x,bottom,h) {
      const w = h * img.width / img.height;
      oval(x,bottom-h*.049,w*.34,h*.025,"#4b223727");
      c.drawImage(img,x-w/2,bottom-h,w,h);
    }
    return { c, box, oval, path, gradient, sparkle, actor };
  }

  const palettes = [
    ["#bd7283","#ecc2b6","#fff2da"], ["#578086","#add0c7","#f6f4da"],
    ["#706292","#c9b5e2","#fff0e1"]
  ];
  function mirror(canvas, doll, shot) {
    const { c,box,oval,path,gradient,sparkle,actor } = paint(canvas);
    const [ink, mid,light] = palettes[shot.tone];
    box(0,0,800,1000,gradient(ink,mid));
    for (let i=0;i<20;i++) box(i*42,0,20,1000,"#fff2dc12");
    box(0,831,800,169,gradient(mid,light,830));
    const arch = (d,color) => {
      c.fillStyle=color;
      c.beginPath(); c.arc(400,365,338-d,Math.PI,Math.PI*2);
      c.lineTo(738-d,890); c.lineTo(62+d,890); c.closePath(); c.fill();
    };
    arch(-7,"#653946"); arch(0,"#e4ad69"); arch(6,"#fff0c9");
    arch(13,"#bd8050"); arch(30,"#ffe4a5"); arch(34,"#a86347");
    arch(38,gradient(mid,light,100,800));
    c.save(); c.clip();
    path([50,430,50,290,700,5,770,5,770,100],"#ffffff38");
    path([50,490,50,467,770,120,770,143],"#ffffff45");
    path([50,748,50,729,770,382,770,400],"#ffffff2b");
    c.restore();
    for (let i=0;i<=16;i++) {
      const a = Math.PI*(1+i/16);
      oval(400+316*Math.cos(a),365+316*Math.sin(a),8,8,light);
    }
    for (const x of [84,716]) for(let y=427;y<857;y+=63) oval(x,y,8,8,light);
    oval(400,899,354,57,"#53343b2e"); oval(400,885,350,56,ink);
    oval(400,874,350,55,"#ffe1aa"); oval(400,872,343,52,light);
    if (shot.close) actor(doll,400,1530,1630);
    else actor(doll,400,914,945);
    for (const [x,y,r] of [[140,286,30],[179,258,11],[660,520,25],[625,554,10],[116,760,16]]) sparkle(x,y,r);
    c.fillStyle=ink; c.font="italic bold 34px Georgia,serif"; c.textAlign="center";
    c.fillText("Dress Lab",400,977);
  }

  function backdrop(reason) {
    const canvas = surface(), { c,box,oval,path,gradient,sparkle } = paint(canvas);
    const cream="#fff3d9", gold="#d79d61", dark="#492d49", wine="#963e59";
    const night = ["dance","stage","birthday"].includes(reason);
    box(0,0,800,1000,night ? gradient("#302543","#93577d") : gradient("#dfaa93",cream));
    box(0,734,800,266,night ? gradient("#73435b","#311d39",734) : gradient("#c68770","#f5ccb3",734));
    for (let i=0;i<=12;i++) path([400+(i-6)*84,734,400+(i-6)*160,1000],"#fff7db36",3);
    box(0,728,800,9,gold);
    function windowPane(x,y,w,h) {
      box(x-13,y-13,w+26,h+26,"#844b50",28);
      box(x-9,y-9,w+18,h+18,cream,24);
      box(x,y,w,h,gradient("#7ea9bd","#ffe5bc",y,y+h),18);
      oval(x+.72*w,y+.29*h,66,66,"#fff3cf");
      box(x,y+.59*h,w,.38*h,"#6498ac");
      for (let i=0;i<8;i++) box(x+w*.53+i%3*21,y+h*.62+i*13,98-i*8,4,"#ffdea4");
      box(x+w*.46,y,12,h,cream);
    }
    function lamps() {
      for (let i=0;i<17;i++) {
        const x=i*50, y=51+Math.sin(i*Math.PI/16)*84;
        path([x,y,x+50,51+Math.sin((i+1)*Math.PI/16)*84],gold,3);
        oval(x,y+9,16,16,"#ffdd8f32"); oval(x,y+9,9,9,cream);
        sparkle(29+((i*121)%751),179+(i*241)%449,6+i%4*4);
      }
    }
    function table() {
      oval(400,681,348,55,cream);
      box(68,683,664,63,wine,20);
      for(const x of [111,650]) box(x,735,34,146,dark);
    }
    function poster(x,y,w,h,a,b) {
      box(x+9,y+14,w,h,"#773e4438"); box(x,y,w,h,dark); box(x+5,y+5,w-10,h-10,gold);
      box(x+12,y+12,w-24,h-24,cream); box(x+28,y+28,w-56,h-56,a);
      oval(x+.52*w,y+.4*h,w*.22,w*.22,b);
      path([x+28,y+h-28,x+28,y+h*.7,x+w*.72,y+h*.51,x+w-28,y+h*.57,x+w-28,y+h-28],dark);
      box(x+w-72,y+h+14,70,21,cream);
    }
    switch(reason) {
      case "date":
        box(0,0,800,727,gradient("#9c746c","#ffefd0",0,700));
        for(const x of [20,400,780]) {
          path([x,34,x-236,657,x+236,657],"#fffae449");
          box(x-25,0,50,38,dark,5);
        }
        poster(-92,201,247,339,"#516b77",cream);
        poster(222,131,356,436,"#c45257","#ffe8a4");
        poster(645,201,247,339,"#698d77","#f7c99f");
        break;
      case "trip":
        windowPane(45,82,710,480);
        box(0,611,800,155,"#384b65",22); box(0,746,800,75,"#596582",30);
        for(const x of [35,568]) box(x,600,197,97,"#eedccb",22);
        box(5,33,790,12,"#844b50");
        break;
      case "stage":
        for(const x of [107,693]) {
          path([x,54,400+(x-400)*.7,775,400-(x-400)*.45,775],"#ffdda030");
          box(x-45,0,90,63,dark,12);
          box(x-41,51,82,12,cream);
        }
        lamps();
        for(const x of [161,641]) {
          box(x-5,497,10,289,"#d8bcc5"); oval(x,492,113,20,gold); oval(x,485,108,14,cream);
          box(x-59,578,118,116,wine,15); box(x-63,580,126,12,cream);
        }
        for(const [r,color] of [[172,dark],[164,gold],[151,cream],[128,wine]]) oval(400,634,r,r,color);
        sparkle(400,634,95);
        break;
      case "dance":
        for(let i=0;i<10;i++) {
          oval(i*92,0,125,153,wine); oval(i*92,0,117,145,"#b25572");
        }
        for(const x of [0,800]) oval(x,379,92,478,wine);
        lamps();
        for(let i=0;i<7;i++) {
          const x=223+i*59, y=209+Math.sin(i*Math.PI/6)*89;
          box(x,0,3,y,gold); oval(x,y,10,24,cream); sparkle(x,y,31);
        }
        break;
      case "birthday":
        lamps(); table();
        for(const x of [113,681,591,184]) {
          const y=231+(x%50)*3;
          path([x,y+60,x+15,y+181,x-12,y+286],cream,2);
          oval(x,y,65,83,x%2 ? "#f4b77e" : "#df7397");
          oval(x-22,y-33,10,20,"#fff6e2a6");
        }
        box(272,549,256,117,cream,28);
        for(let x=300;x<530;x+=40) {
          oval(x,556,19,21,"#e46071"); box(x-4,485,8,57,gold); oval(x,467,8,18,cream);
        }
        break;
      case "photo":
        box(135,98,530,712,"#f4d6c5",35); box(116,84,568,36,dark,15);
        for(const x of [81,719]) {
          box(x-5,299,10,551,dark);
          path([x-112,151,x+30,95,x+131,200,x+112,316,x-12,375,x-118,276],dark);
          oval(x,239,95,112,cream); sparkle(x,239,82,"#ffc980");
        }
        break;
      case "friend":
        windowPane(76,138,648,419); table();
        for(const x of [214,521]) {
          box(x-4,0,8,106,dark); oval(x,120,79,29,gold); oval(x,130,55,14,cream);
          oval(x+51,619,36,30,wine); oval(x+51,619,28,22,cream); box(x-48,570,97,93,wine,21);
        }
        break;
      case "meet":
      case "brave": {
        const shop = reason === "meet";
        windowPane(52,193,696,452);
        for(let i=0;i<10;i++) box(i*80,0,80,183,i%2 ? cream : shop ? wine : "#51827d",22);
        if(shop) {
          for(let i=0;i<12;i++) box(81+i*52,551-i%3*32,44,140+i%3*32,[gold,wine,cream][i%3],6);
          box(50,666,701,41,dark);
        } else {
          box(42,261,716,10,dark);
          for(const x of [173,397,617]) {
            path([x,269,x,303,x-90,359,x+90,359,x,303],dark,5);
            path([x-38,323,x-100,371,x-80,457,x-55,435,x-83,620,x+83,620,x+55,435,x+80,457,x+100,371,x+38,323,x,360],
              x===173 ? wine : x===397 ? cream : "#587884");
          }
        }
        break;
      }
    }
    return canvas;
  }

  function scene(canvas, background, person, companion, focus) {
    const { c, actor } = paint(canvas);
    c.drawImage(background,0,0);
    const left = focus === "guest", right = focus === "other" || focus === "contact";
    if (!companion) actor(person,400,1006,left ? 945 : 815);
    else {
      if (!left) actor(person,218,988,762);
      actor(companion,587,984,right ? 817 : 741);
      if (left) actor(person,214,1002,837);
    }
  }

  function strip(frames, name, title) {
    const page = surface(1932,1000), c = page.getContext("2d");
    c.fillStyle="#fff6e9"; c.fillRect(0,0,page.width,page.height);
    frames.forEach((frame,i) => c.drawImage(frame,36+i*630,36,600,750));
    c.fillStyle="#81384e"; c.font="italic bold 70px Georgia,serif"; c.fillText("Dress Lab",52,915);
    c.textAlign="right"; c.font='bold 46px "Apple SD Gothic Neo", "Noto Sans CJK KR", "Noto Sans CJK JP", sans-serif'; c.fillText(name + "  ·  " + title,1880,906);
    return page;
  }
  window.DressLabFilmArt = { surface, mirror, backdrop, scene, strip };
})();
