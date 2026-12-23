/* Hoop Central — Jarvis shooting workouts */
(function () {
  'use strict';

  const $j = function (selector) { return document.querySelector(selector); };
  const clone = function (value) { return JSON.parse(JSON.stringify(value)); };
  const numberWords = { zero:'0', one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8', nine:'9', ten:'10' };
  const catalog = [
    { id:'left-corner-3', name:'Left Corner 3', x:15, y:70, p:3, aliases:['left corner 3','left corner 3 pointer','left corner three','left corner three pointer','left corner','left baseline 3','left baseline'] },
    { id:'left-wing-3', name:'Left Wing 3', x:85, y:300, p:3, aliases:['left wing 3','left wing 3 pointer','left wing three','left wing three pointer','left wing','left slot 3','left slot'] },
    { id:'top-key-3', name:'Top of Key 3', x:250, y:350, p:3, aliases:['top of the key 3','top of the key three','top of the key three pointer','top of the key 3 pointer','top of key 3','top of key three','top of key','top key 3','top key','top of the arc','top of arc','straight on 3','straight on three','straight away 3','straight away three'] },
    { id:'right-wing-3', name:'Right Wing 3', x:415, y:300, p:3, aliases:['right wing 3','right wing 3 pointer','right wing three','right wing three pointer','right wing','right slot 3','right slot'] },
    { id:'right-corner-3', name:'Right Corner 3', x:485, y:70, p:3, aliases:['right corner 3','right corner 3 pointer','right corner three','right corner three pointer','right corner','right baseline 3','right baseline'] },
    { id:'left-midrange', name:'Left Mid-Range', x:85, y:150, p:2, aliases:['left midrange','left mid range','left mid range jumper','left elbow','left elbow jumper'] },
    { id:'top-midrange', name:'Top Mid-Range', x:250, y:230, p:2, aliases:['top midrange','top mid range','top of the key midrange','top of key midrange','free throw line extended','top of the paint'] },
    { id:'right-midrange', name:'Right Mid-Range', x:415, y:150, p:2, aliases:['right midrange','right mid range','right mid range jumper','right elbow','right elbow jumper'] },
    { id:'paint', name:'Paint', x:250, y:105, p:2, aliases:['paint','in the paint','middle of the paint','paint area'] },
    { id:'free-throw', name:'Free Throw Line', x:250, y:190, p:1, aliases:['free throw','free throws','free throw line','foul line'] },
    { id:'left-block', name:'Left Block', x:220, y:82, p:2, aliases:['left block','left side of the rim','left side rim','mikan left'] },
    { id:'right-block', name:'Right Block', x:280, y:82, p:2, aliases:['right block','right side of the rim','right side rim','mikan right'] }
  ];

  const mikan = {
    t:'Mikan Drill',
    d:'Alternate finishes from the left and right side of the basket. Call your running makes and attempts, then say “next spot” to switch sides.',
    g:20, m:0, preset:'mikan',
    spots:[catalog[10], catalog[11]]
  };
  const defaultDrills = [
    { t:'Free Throw Ladder', d:'Build consistency at the free-throw line.', g:20, m:0, preset:'free-throw', spots:[catalog[9]] },
    { t:'Corner 3 Catch & Shoot', d:'Work both corners. Change sides with “next spot”.', g:25, m:0, preset:'corners', spots:[catalog[0],catalog[4]] },
    { t:'Spot-Up 3s', d:'Work around the arc, one location at a time.', g:25, m:0, preset:'five-out', spots:[catalog[0],catalog[1],catalog[2],catalog[3],catalog[4]] }
  ];

  const Jarvis = {
    rec:null, wantListening:false, listening:false, speaking:false, lastResponse:'',
    lastCommand:'', error:'', undo:null, lastCompletedId:null, recognitionSupported:false
  };

  function ensureData() {
    if (!Array.isArray(S.workouts)) S.workouts = [];
    if (!Array.isArray(S.drills)) S.drills = [];
    S.drills.forEach(function (drill) {
      if (!Array.isArray(drill.spots)) {
        const name = String(drill.t || '').toLowerCase();
        if (name.indexOf('free throw') >= 0) drill.spots = [catalog[9]];
        else if (name.indexOf('corner') >= 0) drill.spots = [catalog[0], catalog[4]];
        else drill.spots = [];
      }
    });
    const presetNames = ['Mikan Drill','Spot-Up 3s'];
    defaultDrills.forEach(function (preset) {
      if (presetNames.indexOf(preset.t) >= 0 && !S.drills.some(function (d) { return d.t === preset.t; })) {
        S.drills.push(clone(preset));
      }
    });
    if (S.drills.some(function (d) { return d.t === 'Mikan Drill'; })) {
      const m = S.drills.find(function (d) { return d.t === 'Mikan Drill'; });
      if (!Array.isArray(m.spots) || !m.spots.length) m.spots = clone(mikan.spots);
    }
    save();
  }

  function normalise(text) {
    let value = String(text || '').toLowerCase().replace(/[’']/g, '').replace(/-/g, ' ').replace(/[,.!?]/g, ' ').replace(/\s+/g, ' ').trim();
    Object.keys(numberWords).forEach(function (word) {
      value = value.replace(new RegExp('\\b' + word + '\\b', 'g'), numberWords[word]);
    });
    return value.replace(/\bthe\b/g, ' ').replace(/\b(?:three pointer|3 pointer|three point|3 point|3pt|two pointer|2 pointer|two point|2 point|jumper|shot|shooting|from|at)\b/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function matchSpot(text) {
    const value = normalise(text);
    const entries = [];
    catalog.forEach(function (spot) {
      spot.aliases.concat([spot.name.toLowerCase()]).forEach(function (alias) {
        entries.push({ spot:spot, alias:normalise(alias) });
      });
    });
    entries.sort(function (a,b) { return b.alias.length - a.alias.length; });
    for (let i=0;i<entries.length;i++) {
      if (value.indexOf(entries[i].alias) >= 0) return entries[i].spot;
    }
    return null;
  }

  function total(w) {
    return (w.spots || []).reduce(function (sum, spot) {
      sum.makes += Number(spot.makes || 0);
      sum.attempts += Number(spot.attempts || 0);
      return sum;
    }, { makes:0, attempts:0 });
  }

  function active() {
    return S.activeWorkout && S.activeWorkout.status === 'active' ? S.activeWorkout : null;
  }

  function spotRecord(template) {
    return {
      id:template.id, name:template.name, x:template.x, y:template.y, p:template.p || 2,
      makes:0, attempts:0, seriesMakes:0, seriesAttempts:0, history:[]
    };
  }

  function selectSpot(template, quiet) {
    const workout = active();
    if (!workout || !template) return false;
    let spot = workout.spots.find(function (item) { return item.id === template.id; });
    if (!spot) {
      spot = spotRecord(template);
      workout.spots.push(spot);
    }
    if (workout.currentSpotId !== spot.id) {
      spot.seriesMakes = 0;
      spot.seriesAttempts = 0;
    }
    workout.currentSpotId = spot.id;
    workout.currentSpotName = spot.name;
    workout.updatedAt = Date.now();
    save();
    if (!quiet) {
      Jarvis.undo = null;
      say('Got it. ' + spot.name + (spot.p === 3 ? ', three pointer.' : spot.p === 1 ? '.' : ', two pointer.'));
    }
    renderJarvisIfVisible();
    return true;
  }

  function selectNextSpot() {
    const workout = active();
    if (!workout) return say('Start a workout first.');
    const templates = workout.templateSpots && workout.templateSpots.length ? workout.templateSpots : catalog;
    const currentIndex = templates.findIndex(function (s) { return s.id === workout.currentSpotId; });
    const next = templates[(currentIndex + 1 + templates.length) % templates.length];
    selectSpot(next, false);
  }

  function attachDrill(drill) {
    const workout = active();
    if (!workout || !drill) return false;
    const templates = Array.isArray(drill.spots) ? drill.spots : [];
    workout.drillId = drill.id || drill.t;
    workout.drillName = drill.t;
    workout.title = drill.t;
    workout.templateSpots = clone(templates);
    workout.updatedAt = Date.now();
    if (templates.length) selectSpot(templates[0], true);
    save();
    say(templates.length ? drill.t + ' selected. Starting at ' + templates[0].name + '.' : drill.t + ' selected. Tell me your first shooting location.');
    renderJarvisIfVisible();
    return true;
  }

  function startWorkout(drill) {
    if (active()) {
      alert('Finish your current workout before starting another one.');
      return;
    }
    Jarvis.undo = null;
    Jarvis.statsMode = 'latest';
    Jarvis.statsWorkoutId = null;
    const templates = drill && Array.isArray(drill.spots) ? clone(drill.spots) : [];
    S.activeWorkout = {
      id:'workout-' + Date.now(),
      title:drill ? drill.t : 'Shooting Workout',
      drillId:drill ? (drill.id || drill.t) : null,
      drillName:drill ? drill.t : '',
      type:drill ? 'drill' : 'open',
      status:'active',
      startedAt:Date.now(),
      endedAt:null,
      templateSpots:templates,
      currentSpotId:null,
      currentSpotName:'',
      spots:[],
      commands:[]
    };
    save();
    go('drills');
    if (drill && templates.length) selectSpot(templates[0], true);
    startListening();
    say(drill ? 'Workout started. ' + drill.t + '. ' + (templates.length ? 'Starting at ' + templates[0].name + '.' : 'Tell me your first location.') : 'New workout started. Tell me your first shooting location.');
    renderJarvisIfVisible();
  }

  function finishWorkout() {
    const workout = active();
    if (!workout) return;
    stopListening();
    workout.status = 'complete';
    workout.endedAt = Date.now();
    workout.updatedAt = workout.endedAt;
    const saved = clone(workout);
    S.workouts.unshift(saved);
    S.activeWorkout = null;
    Jarvis.lastCompletedId = saved.id;
    Jarvis.undo = null;
    save();
    say('Workout saved. You made ' + total(saved).makes + ' out of ' + total(saved).attempts + '.');
    go('drills');
  }

  function recordCumulative(makes, attempts, correction) {
    const workout = active();
    if (!workout) return say('Start a new workout first.');
    const spot = workout.spots.find(function (item) { return item.id === workout.currentSpotId; });
    if (!spot) return say('Tell me your shooting location first.');
    if (makes < 0 || attempts < 1 || makes > attempts) return say('That score does not look right. Try makes out of attempts.');
    Jarvis.undo = clone(workout);
    const oldMakes = Number(spot.seriesMakes || 0);
    const oldAttempts = Number(spot.seriesAttempts || 0);
    if (correction) {
      spot.makes = Math.max(0, Number(spot.makes || 0) - oldMakes + makes);
      spot.attempts = Math.max(0, Number(spot.attempts || 0) - oldAttempts + attempts);
      spot.seriesMakes = makes;
      spot.seriesAttempts = attempts;
    } else {
      const addMakes = makes - oldMakes;
      const addAttempts = attempts - oldAttempts;
      if (addMakes < 0 || addAttempts < 0 || addMakes > addAttempts) {
        Jarvis.undo = null;
        return say('That is lower than the previous running score. Say correction, then your new score.');
      }
      spot.makes += addMakes;
      spot.attempts += addAttempts;
      spot.seriesMakes = makes;
      spot.seriesAttempts = attempts;
    }
    spot.history.push({ at:Date.now(), seriesMakes:makes, seriesAttempts:attempts, correction:!!correction });
    workout.updatedAt = Date.now();
    workout.commands.push({ at:Date.now(), text:makes + ' for ' + attempts, spot:spot.name });
    save();
    const misses = Math.max(0, attempts - makes);
    say(makes + ' for ' + attempts + '.');
    renderJarvisIfVisible();
  }

  function manualShot(made) {
    const workout = active();
    if (!workout) return alert('Start a workout first.');
    const spot = workout.spots.find(function (item) { return item.id === workout.currentSpotId; });
    if (!spot) return alert('Select a shooting location first.');
    Jarvis.undo = clone(workout);
    spot.attempts += 1;
    spot.seriesAttempts += 1;
    if (made) { spot.makes += 1; spot.seriesMakes += 1; }
    spot.history.push({ at:Date.now(), manual:true, made:!!made });
    workout.updatedAt = Date.now();
    save();
    say(made ? 'Make.' : 'Miss.');
    renderJarvisIfVisible();
  }

  function undoLast() {
    const workout = active();
    if (!workout || !Jarvis.undo) return say('There is nothing to undo yet.');
    S.activeWorkout = clone(Jarvis.undo);
    Jarvis.undo = null;
    save();
    say('Last score update undone.');
    renderJarvisIfVisible();
  }

  function startListening() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      Jarvis.error = 'Voice recognition is not supported in this browser. Use the manual command box or shot buttons.';
      Jarvis.wantListening = false;
      renderJarvisIfVisible();
      return;
    }
    Jarvis.recognitionSupported = true;
    Jarvis.wantListening = true;
    Jarvis.error = '';
    if (Jarvis.rec) { try { Jarvis.rec.onend = null; Jarvis.rec.stop(); } catch (e) {} }
    const rec = new Recognition();
    Jarvis.rec = rec;
    rec.lang = 'en-GB';
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = function () { Jarvis.listening = true; Jarvis.error = ''; renderJarvisIfVisible(); };
    rec.onresult = function (event) {
      for (let i=event.resultIndex;i<event.results.length;i++) {
        if (!event.results[i].isFinal) continue;
        const transcript = event.results[i][0].transcript || '';
        Jarvis.lastCommand = transcript;
        handleCommand(transcript);
      }
    };
    rec.onerror = function (event) {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        Jarvis.wantListening = false;
        Jarvis.error = 'Microphone permission was blocked. Allow microphone access for this site in your browser settings.';
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        Jarvis.error = 'Voice recognition issue: ' + event.error + '. You can still enter commands manually.';
      }
      renderJarvisIfVisible();
    };
    rec.onend = function () {
      Jarvis.listening = false;
      if (Jarvis.wantListening && !Jarvis.speaking && active()) {
        setTimeout(function () { if (Jarvis.wantListening && !Jarvis.speaking && active()) startListening(); }, 450);
      } else renderJarvisIfVisible();
    };
    try { rec.start(); }
    catch (error) {
      Jarvis.listening = false;
      Jarvis.error = 'Could not start the microphone. Tap Listen again and check browser permissions.';
      renderJarvisIfVisible();
    }
  }

  function stopListening() {
    Jarvis.wantListening = false;
    Jarvis.listening = false;
    if (Jarvis.rec) {
      try { Jarvis.rec.onend = null; Jarvis.rec.stop(); } catch (e) {}
      Jarvis.rec = null;
    }
    renderJarvisIfVisible();
  }

  function say(message) {
    Jarvis.lastResponse = message;
    renderJarvisIfVisible();
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') return;
    Jarvis.speaking = true;
    if (Jarvis.rec) { try { Jarvis.rec.stop(); } catch (e) {} }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = 'en-GB';
      utterance.rate = 1.02;
      utterance.pitch = 0.9;
      utterance.onend = function () {
        Jarvis.speaking = false;
        if (Jarvis.wantListening && active()) startListening();
      };
      utterance.onerror = function () {
        Jarvis.speaking = false;
        if (Jarvis.wantListening && active()) startListening();
      };
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      Jarvis.speaking = false;
    }
  }

  function handleCommand(raw) {
    const value = normalise(raw);
    const workout = active();
    if (!workout) {
      const named = S.drills.find(function (d) { return value.indexOf(normalise(d.t)) >= 0; });
      if (named) return startWorkout(named);
      if (/new workout|start workout|begin workout/.test(value)) return startWorkout(null);
      return say('Press New Workout or say the name of a saved drill to begin.');
    }
    workout.commands.push({ at:Date.now(), text:String(raw) });
    if (/end workout|finish workout|stop workout|save workout/.test(value)) return finishWorkout();
    if (/^(?:make|made|hit|swish)$/.test(value)) return manualShot(true);
    if (/^(?:miss|missed|no good)$/.test(value)) return manualShot(false);
    if (/undo last|undo that|take that back/.test(value)) return undoLast();
    if (/stop listening|mute Z.E.R.O.|microphone off/.test(value)) { stopListening(); return say('Voice control paused.'); }
    if (/start listening|listen again|Z.E.R.O. listen/.test(value)) { startListening(); return say('Listening.'); }

    const drill = S.drills.find(function (d) {
      const title = normalise(d.t);
      return title.length > 2 && value.indexOf(title) >= 0;
    });
    if (drill) {
      if (total(workout).attempts === 0) return attachDrill(drill);
      return say('Finish this workout before switching drills.');
    }

    const spot = matchSpot(value);
    const nextWithName = value.match(/next spot (?:is |to )?(.+)/);
    if (spot) {
      selectSpot(spot, true);
      if (!nextWithName && !/\d+\s*(?:for|out of|of)\s*\d+/.test(value)) {
        say('Got it. ' + spot.name + (spot.p === 3 ? ', three pointer.' : '.'));
        return;
      }
    } else if (/next spot|next location|change spot/.test(value)) {
      selectNextSpot();
      return;
    }

    const scoreText = value.replace(/\b(?:correction|correct that|actually)\b/g, '').trim();
    const score = scoreText.match(/(\d+)\s*(?:for|out of|of)\s*(\d+)/);
    if (score) return recordCumulative(Number(score[1]), Number(score[2]), /\bcorrection\b|\bactually\b/.test(value));
    if (/left wing|right wing|corner|top of (?:the )?key|paint|block|free throw|midrange|mid range|elbow|arc/.test(value)) return say('I could not match that exact spot. Tap the court to choose it, or try a location like top of the key three pointer.');
    say('I heard you. Try a location, a running score like 3 for 5, next spot, undo last, or end workout.');
  }

  function manualCommand() {
    const input = $j('#jarvisCommand');
    if (!input || !input.value.trim()) return;
    const text = input.value.trim();
    input.value = '';
    handleCommand(text);
  }

  function chartHtml(workout) {
    if (!workout || !workout.spots || !workout.spots.length) {
      return '<div class="hint">Your shooting chart will build as you log locations and attempts.</div>';
    }
    const overlays = workout.spots.map(function (spot) {
      const percentage = spot.attempts ? Math.round(spot.makes / spot.attempts * 100) : null;
      const color = percentage == null ? '#a89b8c' : percentage >= 60 ? '#39ff14' : percentage >= 40 ? '#ffb020' : '#ff2d4a';
      const label = percentage == null ? '—' : percentage + '%';
      return '<g transform="translate(' + spot.x + ' ' + spot.y + ')">' +
        '<circle r="20" fill="#080706" fill-opacity=".78" stroke="' + color + '" stroke-width="3"/>' +
        '<circle r="15" fill="' + color + '" fill-opacity=".2"/>' +
        '<text x="0" y="4" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">' + label + '</text>' +
        '</g>';
    }).join('');
    return '<div class="card" style="padding:5px"><div class="hint">Workout heatmap · percentage at each location</div>' +
      court('', overlays, 'style="width:100%;max-height:54dvh;display:block"') +
      '<div class="hint"><span style="color:#39ff14">●</span> 60%+ &nbsp; <span style="color:#ffb020">●</span> 40–59% &nbsp; <span style="color:#ff2d4a">●</span> Below 40%</div></div>';
  }

  function workoutStats(workout) {
    const sums = total(workout);
    const pct = sums.attempts ? Math.round(sums.makes / sums.attempts * 100) + '%' : '—';
    return '<div class="grid">' +
      '<div class="tile"><small>MAKES</small><b class="D">' + sums.makes + '</b></div>' +
      '<div class="tile"><small>ATTEMPTS</small><b class="D">' + sums.attempts + '</b></div>' +
      '<div class="tile"><small>ACCURACY</small><b class="D" style="color:var(--g)">' + pct + '</b></div></div>';
  }

  function spotRows(workout) {
    return (workout.spots || []).map(function (spot) {
      const pct = spot.attempts ? Math.round(spot.makes / spot.attempts * 100) : null;
      const misses = Math.max(0, spot.attempts - spot.makes);
      return '<div class="rk"><b class="D" style="color:' + (pct == null ? 'var(--mu)' : pct >= 60 ? '#39ff14' : pct >= 40 ? '#ffb020' : '#ff2d4a') + '">' + (pct == null ? '—' : pct + '%') + '</b>' +
        '<div class="g1"><div class="row"><b>' + esc(spot.name) + '</b><span class="g1"></span><span>' + spot.makes + '/' + spot.attempts + '</span></div>' +
        '<div class="hint" style="text-align:left">Makes ' + spot.makes + ' · Misses ' + misses + '</div>' +
        '<div class="bar"><i style="width:' + (pct || 0) + '%;background:' + (pct == null ? 'var(--mu)' : pct >= 60 ? '#39ff14' : pct >= 40 ? '#ffb020' : '#ff2d4a') + '"></i></div></div></div>';
    }).join('');
  }

  function visibleWorkout() {
    const current=active();
    if(current)return current;
    const zero=(S.workouts||[])[0]||null;
    const manual=(S.manualWorkouts||[])[0]||null;
    if(!manual)return zero;
    if(!zero||Number(manual.startedAt||0)>Number(zero.startedAt||0)){
      const zoneIds=['left-corner-3','left-wing-3','top-key-3','right-wing-3','right-corner-3','left-midrange','top-midrange','right-midrange','paint'];
      const grouped={};
      (manual.shots||[]).forEach(function(shot){
        const id=zoneIds[Number(shot.z)];
        if(!id)return;
        if(!grouped[id]){
          const template=catalog.find(function(item){return item.id===id;});
          if(!template)return;
          grouped[id]={id:id,name:template.name,x:template.x,y:template.y,p:template.p,makes:0,attempts:0};
        }
        grouped[id].attempts++;
        if(shot.m)grouped[id].makes++;
      });
      return {id:manual.id,title:manual.title,status:'complete',spots:Object.keys(grouped).map(function(id){return grouped[id];})};
    }
    return zero;
  }
  function workoutOverlay(workout) {
    if (window.hcCourtMarkersCleared || !workout || !Array.isArray(workout.spots)) return '';
    return workout.spots.filter(function (spot) {
      return Number(spot.attempts || 0) > 0;
    }).map(function (spot) {
      const makes = Number(spot.makes || 0);
      const attempts = Number(spot.attempts || 0);
      const misses = Math.max(0, attempts - makes);
      const isMake = makes >= misses;
      const count = isMake ? makes : misses;
      const size = Math.min(46, 14 + count * 3.2);
      const half = size / 2;
      const color = isMake ? '#24c879' : '#f05261';
      const pos = {x:Number(spot.x)||250,y:Number(spot.y)||190};
      const path = isMake
        ? 'M ' + (-half*.62) + ' 0 L ' + (-half*.16) + ' ' + (half*.48) + ' L ' + (half*.68) + ' ' + (-half*.48)
        : 'M ' + (-half*.48) + ' ' + (-half*.48) + ' L ' + (half*.48) + ' ' + (half*.48) + ' M ' + (half*.48) + ' ' + (-half*.48) + ' L ' + (-half*.48) + ' ' + (half*.48);
      return '<g class="hc-zero-result" transform="translate(' + pos.x + ' ' + pos.y + ')" aria-label="' + makes + ' makes, ' + misses + ' misses">' +
        '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="' + Math.max(3.5,size*.14) + '" stroke-linecap="round" stroke-linejoin="round" opacity=".98"/>' +
        '</g>';
    }).join('');
  }
  function workoutChart(workout, compact) {
    const pickers = workout && workout.status === 'active' ? '<g class="hc-spot-pickers">' + catalog.map(function (spot) { const selected = workout.currentSpotId === spot.id; return '<g onclick="selectJarvisSpot(&quot;' + spot.id + '&quot;)" style="cursor:pointer"><circle cx="' + spot.x + '" cy="' + spot.y + '" r="' + (selected ? 19 : 15) + '" fill="' + (selected ? '#ffad6c' : '#0b1117') + '" fill-opacity="' + (selected ? '.34' : '.48') + '" stroke="' + (selected ? '#ffad6c' : '#dce6ee') + '" stroke-width="' + (selected ? 3 : 1.8) + '" stroke-dasharray="' + (selected ? 'none' : '3 3') + '"/><text x="' + spot.x + '" y="' + (spot.y + 4) + '" text-anchor="middle" fill="#fff" font-size="' + (selected ? 13 : 11) + '" font-weight="900">' + (selected ? '✓' : '+') + '</text></g>'; }).join('') + '</g>' : '';
    return '<div class="hc-court-wrap">' + court('', workoutOverlay(workout) + pickers, 'style="width:100%;max-height:' + (compact ? '52dvh' : '66dvh') + ';display:block"') + '</div>';
  }
  function allStatsWorkouts() {
    const list = (S.workouts || []).slice();
    if (active()) list.unshift(clone(active()));
    return list;
  }
  function aggregateWorkouts(list) {
    const result = { id:'practice-total', title:'All practice workouts', status:'complete', spots:[] }, map = {};
    (list || []).forEach(function (w) {
      (w.spots || []).forEach(function (spot) {
        if (!map[spot.id]) map[spot.id] = { id:spot.id, name:spot.name, x:spot.x, y:spot.y, p:spot.p, makes:0, attempts:0 };
        map[spot.id].makes += Number(spot.makes || 0);
        map[spot.id].attempts += Number(spot.attempts || 0);
      });
    });
    const zoneIds = ['left-corner-3','left-wing-3','top-key-3','right-wing-3','right-corner-3','left-midrange','top-midrange','right-midrange','paint'];
    (S.shots || []).filter(function (shot) { return shot.md === 'p'; }).forEach(function (shot) {
      const id = zoneIds[Number(shot.z)];
      if (!id) return;
      if (!map[id]) map[id] = { id:id, name:Z[Number(shot.z)], x:shot.x, y:shot.y, p:shot.p, makes:0, attempts:0 };
      map[id].makes += Number(!!shot.m);
      map[id].attempts += 1;
    });
    result.spots = Object.keys(map).map(function (id) { return map[id]; });
    return result;
  }
  function statsWorkoutPanel() {
    const list = allStatsWorkouts(), mode = Jarvis.statsMode || 'latest';
    let w = mode === 'total' ? aggregateWorkouts(list) : mode === 'single' ? list.find(function (x) { return x.id === Jarvis.statsWorkoutId; }) : list[0];
    let html = '<section class="hc-section"><div class="hc-section-head"><div><div class="hc-eyebrow">PRACTICE</div><h2>Workout shot chart</h2></div><button class="btn hc-small hc-jarvis-home" onclick="go(&quot;drills&quot;)">Workout home ↗</button></div>';
    if (mode === 'history') {
      html += '<div class="card">' + (list.length ? list.map(function (x) {
        const t = total(x), p = t.attempts ? Math.round(t.makes / t.attempts * 100) : 0;
        return '<div class="hc-history-row"><div class="g1"><b>' + esc(x.title || 'Shooting Workout') + '</b><div class="hc-rank-sub">' + new Date(x.startedAt).toLocaleDateString() + ' · ' + t.makes + '/' + t.attempts + ' · ' + p + '%</div></div><button class="btn hc-small" onclick="jarvisStatsView(&quot;' + x.id + '&quot;)">View</button></div>';
      }).join('') : '<div class="hint">No workouts yet.</div>') + '</div><div class="hc-chart-actions"><button class="btn" onclick="jarvisStatsMode(&quot;latest&quot;)">Latest workout</button><button class="btn on" onclick="jarvisStatsMode(&quot;total&quot;)">Practice total</button></div>';
    } else if (!w) {
      html += '<div class="card hc-empty"><span class="hint">Start a workout to build your practice chart.</span><button class="btn on" onclick="startJarvisWorkout()">New workout</button></div>';
    } else {
      const t = total(w), p = t.attempts ? Math.round(t.makes / t.attempts * 100) : 0;
      html += '<div class="card hc-chart-card"><div class="hc-chart-meta"><div><div class="hc-eyebrow">' + (mode === 'total' ? 'ALL WORKOUTS' : mode === 'single' ? 'SAVED WORKOUT' : active() ? 'CURRENT SESSION' : 'LATEST SESSION') + '</div><b>' + esc(w.title) + '</b></div><div class="hc-chart-percent">' + p + '%<small>' + t.makes + ' / ' + t.attempts + '</small></div></div>' + workoutChart(w, true) + '<div class="hc-chart-actions"><button class="btn" onclick="jarvisStatsMode(&quot;history&quot;)">All previous workouts</button><button class="btn on" onclick="jarvisStatsMode(&quot;total&quot;)">Practice total</button></div></div>';
    }
    if (mode === 'total') html += '<div class="hc-chart-actions"><button class="btn" onclick="jarvisStatsMode(&quot;latest&quot;)">Latest workout</button><button class="btn" onclick="jarvisStatsMode(&quot;history&quot;)">Workout history</button></div>';
    if (mode === 'single') html += '<button class="btn" onclick="jarvisStatsMode(&quot;history&quot;)">Back to all workouts</button>';
    return html + '</section>';
  }
  function practiceSpotRanking() {
    const map = [['left-corner-3',0],['left-wing-3',1],['top-key-3',2],['right-wing-3',3],['right-corner-3',4],['left-midrange',5],['top-midrange',6],['right-midrange',7],['paint',8]];
    const values = Z.map(function (name) { return { name:name, makes:0, attempts:0 }; });
    (S.shots || []).filter(function (x) { return x.md === 'p'; }).forEach(function (x) {
      const i = Number(x.z); if (values[i]) { values[i].makes += Number(!!x.m); values[i].attempts += 1; }
    });
    allStatsWorkouts().forEach(function (w) {
      (w.spots || []).forEach(function (spot) {
        const entry = map.find(function (pair) { return pair[0] === spot.id; });
        if (entry) { values[entry[1]].makes += Number(spot.makes || 0); values[entry[1]].attempts += Number(spot.attempts || 0); }
      });
    });
    const ranked = values.filter(function (x) { return x.attempts > 0; }).sort(function (a,b) { return b.makes/b.attempts-a.makes/a.attempts || b.attempts-a.attempts; });
    return '<section class="hc-section"><div class="hc-section-head"><div><div class="hc-eyebrow">BREAKDOWN</div><h2>Shooting spots</h2></div></div><div class="card">' +
      (ranked.length ? ranked.map(function (x,i) {
        const p = Math.round(x.makes/x.attempts*100), c = p>=60?'#39d98a':p>=40?'#f2b65d':'#ef6670';
        return '<div class="hc-rank-row"><span class="hc-rank-index">' + (i+1) + '</span><div class="g1"><div class="row"><b>' + esc(x.name) + '</b><span class="g1"></span><strong style="color:' + c + '">' + p + '%</strong></div><div class="hc-rank-sub">' + x.makes + ' makes · ' + (x.attempts-x.makes) + ' misses</div><div class="bar"><i style="width:' + p + '%;background:' + c + '"></i></div></div></div>';
      }).join('') : '<div class="hint">Shooting spots appear after your first workout.</div>') + '</div></section>';
  }
  function jarvisPg() {
    ensureData();
    const w = active(), completed = S.workouts || [];
    if (w) {
      const current = w.spots.find(function (x) { return x.id === w.currentSpotId; }), sums = total(w);
      return hd() +
        '<div class="hc-live-top"><div class="hc-live-title"><span class="hc-live-dot ' + (Jarvis.listening?'is-live':'') + '"></span><div><div class="hc-eyebrow">' + (Jarvis.listening?'VOICE LISTENING':Jarvis.wantListening?'CONNECTING':'VOICE PAUSED') + '</div><h2>' + esc(w.title || 'Shooting workout') + '</h2></div></div><div class="hc-live-controls"><button class="btn" onclick="toggleJarvisListening()">' + (Jarvis.wantListening?'Pause':'Listen') + '</button><button class="btn" onclick="jarvisUndo()">Undo</button><button class="btn hc-make" onclick="jarvisManualShot(1)">Make</button><button class="btn hc-miss" onclick="jarvisManualShot(0)">Miss</button><button class="btn warn" onclick="finishJarvisWorkout()">End</button></div></div>' +
        (Jarvis.error?'<div class="hc-error">' + esc(Jarvis.error) + '</div>':'') +
        '<div class="hc-live-score"><div><span class="hc-eyebrow">CURRENT SPOT</span><b>' + esc(current?current.name:'Say a shooting location') + '</b></div><div class="hc-live-numbers"><strong>' + (current?current.makes:0) + '/' + (current?current.attempts:0) + '</strong><small>' + (current&&current.attempts?Math.round(current.makes/current.attempts*100)+'%':'—') + '</small></div></div>' +
        '<div class="hint" style="text-align:left;margin:0 0 7px">Tap a marked court location or say it aloud. Say “make” or “miss” to log one shot.</div><div class="hc-live-chart">' + workoutChart(w,false) + '</div><div class="hc-live-total" style="text-align:right;margin-top:7px">' + sums.makes + ' / ' + sums.attempts + ' makes</div>';
    }
    let html = hd() + '<div class="hc-page-title"><div><div class="hc-eyebrow">VOICE-ASSISTED TRAINING</div><h2>Voice-assisted workouts</h2></div><button class="btn on" onclick="startJarvisWorkout()">New workout</button></div><div class="card"><div class="hc-section-head"><div><div class="hc-eyebrow">QUICK START</div><h2>Saved drills</h2></div></div>';
    html += S.drills.length ? S.drills.map(function (d,i) {
      const locs = (d.spots || []).map(function (x) { return x.name; }).join(' · ') || 'Choose locations by voice';
      return '<div class="hc-drill-row"><div class="g1"><b>' + esc(d.t) + '</b><div class="hc-rank-sub">' + esc(locs) + '</div></div><button class="btn on hc-small" onclick="startJarvisDrill(' + i + ')">Start</button></div>';
    }).join('') : '<div class="hint">Create a saved drill in the Drills tab.</div>';
    html += '</div>';
    if (completed.length) html += '<div class="card"><div class="hc-section-head"><h2>Last session</h2><b>' + total(completed[0]).makes + '/' + total(completed[0]).attempts + '</b></div><button class="btn" onclick="go(&quot;stats&quot;)">View in Stats</button></div>';
    return html;
  }

  function completedWorkoutHtml(workout) {
    const time = workout.startedAt ? new Date(workout.startedAt).toLocaleString() : '';
    return '<div class="card"><div class="row"><div class="g1"><h2>' + esc(workout.title || 'Shooting Workout') + '</h2><div class="hint" style="text-align:left">' + esc(time) + (workout.drillName ? ' · ' + esc(workout.drillName) : '') + '</div></div><span class="badge"><b class="D">✓</b><em>Saved</em></span></div></div>' +
      workoutStats(workout) + chartHtml(workout) + '<div class="card"><h2>Spot-by-spot results</h2>' + (workout.spots && workout.spots.length ? spotRows(workout) : '<div class="hint">No shots were logged in this workout.</div>') + '</div>';
  }

  function openWorkout(id) {
    const workout = S.workouts.find(function (w) { return w.id === id; });
    if (!workout) return;
    window.jarvisViewedWorkout = workout;
    renderJarvisIfVisible();
  }

  function renderJarvisIfVisible() {
    if (typeof tab !== 'undefined' && ['drills','stats','court'].indexOf(tab) >= 0) render();
  }

  function startNewWorkout() { startWorkout(null); }
  function startSavedDrill(index) { const drill = S.drills[index]; if (drill) startWorkout(drill); }
  function toggleListening() { if (Jarvis.wantListening) stopListening(); else startListening(); }
  function endWorkout() { finishWorkout(); }
  function manualShotPublic(made) { manualShot(Number(made) === 1); }
  function undoPublic() { undoLast(); }
  function manualCommandPublic() { manualCommand(); }

  function manualWorkoutTitle(workout) {
    const counts = {};
    (workout.shots || []).forEach(function (shot) { const name = Z[Number(shot.z)] || 'Shooting'; counts[name] = (counts[name] || 0) + 1; });
    const top = Object.keys(counts).sort(function(a,b){return counts[b]-counts[a]})[0];
    return top ? top + (top.indexOf('3') >= 0 ? 's' : '') : 'Shooting Workout';
  }
  function saveManualWorkout() {
    const workout = S.manualWorkout;
    if (!workout) return;
    workout.endedAt = Date.now();
    workout.title = manualWorkoutTitle(workout);
    workout.status = 'complete';
    S.manualWorkouts = Array.isArray(S.manualWorkouts) ? S.manualWorkouts : [];
    S.manualWorkouts.unshift(clone(workout));
    window.hcManualViewingId = workout.id;
    S.manualWorkout = null;
    save();
  }
  function finishManualWorkout() { if (!S.manualWorkout) return; saveManualWorkout(); render(); }
  function startManualWorkout() {
    if (active()) { alert('Finish your current workout before starting a manual workout.'); return; }
    if (S.manualWorkout) saveManualWorkout();
    S.manualWorkouts = Array.isArray(S.manualWorkouts) ? S.manualWorkouts : [];
    S.manualWorkout = {id:'manual-' + Date.now(),type:'manual',status:'active',startedAt:Date.now(),endedAt:null,shots:[],title:'New workout'};
    window.hcManualViewingId = null;
    S.mode = 'practice'; pend = null; cl(); save(); go('court');
  }
  function manualWorkoutHistory() {
    const list = (S.manualWorkouts || []).concat(S.workouts || []).sort(function(a,b){return Number(b.startedAt||0)-Number(a.startedAt||0)});
    return '<div class="card hc-workout-history"><div class="hc-section-head"><h2>Previous workouts</h2><span class="hc-rank-sub">' + list.length + ' saved</span></div>' +
      (list.length ? list.map(function(w) {
        const isManual = w.type === 'manual';
        const totalShots = isManual ? (w.shots || []).length : total(w).attempts;
        const date = w.startedAt ? new Date(w.startedAt).toLocaleDateString() : '';
        return '<button class="hc-history-row hc-history-button" onclick="' + (isManual ? 'viewManualWorkout(&quot;' + w.id + '&quot;)' : 'openJarvisWorkout(&quot;' + w.id + '&quot;)') + '"><span class="g1"><b>' + esc(w.title || 'Shooting Workout') + '</b><small>' + esc(date) + ' · ' + totalShots + ' shots/attempts</small></span><span class="hc-workout-type ' + (isManual ? 'manual' : 'jarvis') + '">' + (isManual ? 'NORMAL' : 'Z.E.R.O.') + '</span><span>›</span></button>';
      }).join('') : '<div class="hint">Your completed workouts will appear here.</div>') + '</div>';
  }
  function viewManualWorkout(id) {
    window.hcManualViewingId = id;
    S.mode = 'practice'; S.manualWorkout = null; save(); go('court');
  }
  function enhancedCourtPage() {
    let html = originalCourtPage();
    if (S.mode === 'practice') {
      const workout = visibleWorkout();
      if (workout) html = html.replace('</svg>', workoutOverlay(workout) + '</svg>');
      html = html.replace(/<div class="sc">[\s\S]*?<\/div>/, '');
      const activeManual = !!S.manualWorkout;
      const viewing = window.hcManualViewingId ? (S.manualWorkouts || []).find(function(w){return w.id === window.hcManualViewingId;}) : null;
      html = html.replace('<div class="card" style="padding:5px">', '<div class="card hc-main-court" style="padding:8px">');
      const history = '<button class="btn hc-history-toggle" onclick="toggleManualHistory()">' + (window.hcShowWorkoutHistory ? 'Hide previous workouts' : 'View previous workouts') + '</button>' + (window.hcShowWorkoutHistory ? manualWorkoutHistory() : '');
      /* Workout history is displayed in Drills, not on the Court. */
    }
    return html;
  }
  window.startManualWorkout = startManualWorkout;
  window.finishManualWorkout = finishManualWorkout;
  window.viewManualWorkout = viewManualWorkout;
  window.toggleManualHistory = function(){window.hcShowWorkoutHistory=!window.hcShowWorkoutHistory;render();};
  const originalManualLg = window.lg;
  window.lg = function(m) {
    originalManualLg(m);
    if (S.manualWorkout && S.mode === 'practice') {
      const shot = S.shots[S.shots.length - 1];
      if (shot && shot.manualWorkoutId === S.manualWorkout.id) {
        S.manualWorkout.shots.push(clone(shot));
        S.manualWorkout.title = manualWorkoutTitle(S.manualWorkout);
        save();
        render();
      }
    }
  };

  function enhancedDrillPage() {
    ensureData();
    let html = hd() + '<button class="btn on" style="width:100%;margin-bottom:8px" onclick="jarvisEditDrill(-1)">＋ New saved drill</button>';
    if (!S.drills.length) return html + '<div class="hint">No saved drills yet.</div>';
    html += S.drills.map(function (d,i) {
      const locations = (d.spots || []).map(function (s) { return s.name; }).join(' · ');
      return '<div class="drill"><h2>' + esc(String(d.t || "").replace(/ /g, String.fromCharCode(160))) + '</h2><p>' + esc(d.d || '') + '</p>' +
        (locations ? '<div class="hint" style="text-align:left">' + esc(locations) + '</div>' : '') +
        '<div class="row" style="margin-top:9px;flex-wrap:wrap"><button class="pb" onclick="jarvisStartDrill(' + i + ')">▶ Start drill</button><button class="pb" onclick="jarvisEditDrill(' + i + ')">Edit</button><button class="pb" onclick="jarvisDeleteDrill(' + i + ')">Delete</button><span class="g1"></span><b class="D">' + (d.m || 0) + '/' + (d.g || 0) + '</b></div></div>';
    }).join('');
    return html;
  }

  function editDrill(index) {
    ensureData();
    const drill = index < 0 ? {t:'',d:'',g:20,m:0,spots:[]} : S.drills[index];
    const chosen = (drill.spots || []).map(function (s) { return s.id; });
    const options = catalog.map(function (spot) {
      return '<label style="display:flex;align-items:center;gap:8px;padding:7px 2px;border-bottom:1px solid var(--ln)"><input class="jarvisDrillSpot" type="checkbox" value="' + spot.id + '" ' + (chosen.indexOf(spot.id) >= 0 ? 'checked' : '') + ' style="width:18px;height:18px;margin:0;flex:none"><span>' + esc(spot.name) + '</span><span class="g1"></span><small style="color:var(--mu)">' + (spot.p === 3 ? '3PT' : spot.p === 1 ? 'FT' : '2PT') + '</small></label>';
    }).join('');
    document.querySelector('#ov').innerHTML = '<div class="sheet" style="max-height:88dvh;overflow-y:auto"><h2>' + (index < 0 ? 'New saved drill' : 'Edit saved drill') + '</h2>' +
      '<input id="jarvisDrillTitle" placeholder="Drill name" value="' + esc(drill.t || '') + '">' +
      '<textarea id="jarvisDrillDescription" rows="3" placeholder="What are you working on?">' + esc(drill.d || '') + '</textarea>' +
      '<div class="row"><span style="color:var(--mu)">Target makes</span><input id="jarvisDrillGoal" type="number" min="1" value="' + Math.max(1, Number(drill.g || 20)) + '" style="margin:0"></div>' +
      '<h2 style="margin-top:14px">Shooting locations</h2><div class="hint" style="text-align:left">Select one or more places. During the drill, say “next spot” to move through them.</div>' + options +
      '<div class="row" style="margin-top:14px"><button class="btn g1" onclick="cl()">Cancel</button><button class="btn on g1" onclick="jarvisSaveDrill(' + index + ')">Save drill</button></div></div>';
  }

  function saveDrill(index) {
    const title = ($j('#jarvisDrillTitle') && $j('#jarvisDrillTitle').value.trim()) || 'Untitled drill';
    const description = $j('#jarvisDrillDescription') ? $j('#jarvisDrillDescription').value : '';
    const goal = Math.max(1, Number($j('#jarvisDrillGoal') && $j('#jarvisDrillGoal').value) || 1);
    const ids = Array.from(document.querySelectorAll('.jarvisDrillSpot:checked')).map(function (el) { return el.value; });
    const spots = ids.map(function (id) { return catalog.find(function (s) { return s.id === id; }); }).filter(Boolean).map(clone);
    const item = { t:title, d:description, g:goal, spots:spots, m:index < 0 ? 0 : Number(S.drills[index].m || 0) };
    if (index < 0) S.drills.unshift(item);
    else Object.assign(S.drills[index], item);
    save();
    cl();
    go('drills');
  }

  function deleteDrill(index) {
    if (!confirm('Delete this saved drill?')) return;
    S.drills.splice(index,1);
    save();
    go('drills');
  }

  function viewCompleted(id) {
    const workout = S.workouts.find(function (w) { return w.id === id; });
    if (!workout) return;
    go('drills');
    const root = document.querySelector('main');
    if (root) {
      const page = completedWorkoutHtml(workout);
      root.innerHTML = hd() + '<button class="btn" onclick="go(&quot;drills&quot;)">← Workouts</button>' + page;
    }
  }

  const originalCourtPage = courtPg;
  const originalStatsPage = PG.stats;
  courtPg = enhancedCourtPage;
  PG.court = enhancedCourtPage;
  PG.stats = function () {
    if (sub === 'heat') return hd() + flt() + seg([['over','Overview'],['heat','Hotspots'],['trend','Trend']],sub,'setS') + statsWorkoutPanel() + practiceSpotRanking();
    let html = originalStatsPage();
    if (sub === 'over') html += practiceSpotRanking();
    return html;
  };
  PG.jarvis = jarvisPg;
  PG.drills = enhancedDrillPage;

  window.startJarvisWorkout = startNewWorkout;
  window.startJarvisDrill = startSavedDrill;
  window.toggleJarvisListening = toggleListening;
  window.finishJarvisWorkout = endWorkout;
  window.jarvisManualShot = manualShotPublic;
  window.selectJarvisSpot = function (id) { const spot = catalog.find(function (item) { return item.id === id; }); if (spot) selectSpot(spot, false); };
  window.jarvisUndo = undoPublic;
  window.jarvisManualCommand = manualCommandPublic;
  window.jarvisEditDrill = editDrill;
  window.jarvisSaveDrill = saveDrill;
  window.jarvisDeleteDrill = deleteDrill;
  window.jarvisStartDrill = startSavedDrill;
  window.openJarvisWorkout = viewCompleted;
  window.jarvisHandleCommand = handleCommand;
  window.jarvisStatsMode = function (mode) { Jarvis.statsMode = mode; Jarvis.statsWorkoutId = null; render(); };
  window.jarvisStatsView = function (id) { Jarvis.statsMode = 'single'; Jarvis.statsWorkoutId = id; render(); };


  /* Workout library: plans contain editable drills; legacy Z.E.R.O. drills remain intact. */
  function hcPlans(){
    if(!Array.isArray(S.workoutPlans)) S.workoutPlans=[];
    if(!S.workoutPlansMigrated){
      if(Array.isArray(S.drills)&&S.drills.length){
        S.workoutPlans.push({id:'plan-imported-'+Date.now(),name:'Imported drills',description:'Your previously saved drills, grouped into a workout so they remain easy to find.',duration:null,createdAt:Date.now(),drills:S.drills.map(function(d,i){return {id:'import-'+i+'-'+Date.now(),name:d.t||'Saved drill',description:d.d||'',duration:null,reps:d.g?d.g+' target makes':''};})});
      }
      S.workoutPlansMigrated=true;
      save();
    }
  }
  function hcEscLines(value){
    return esc(String(value||'')).split(/\\r?\\n/).map(function(line){return line.trim()?'<li>'+line+'</li>':'';}).join('');
  }
  function hcPlanPage(){
    ensureData(); hcPlans();
    if(window.hcWorkoutBuilderMessages) return hcBuilderPage();
    if(window.hcWorkoutPlanId) return hcPlanDetail(window.hcWorkoutPlanId);
    const plans=S.workoutPlans;
    return hd()+
      '<div class="hc-page-title"><div><div class="hc-eyebrow">TRAINING&nbsp;LIBRARY</div><h2>My&nbsp;Workouts</h2></div></div>'+
      '<div class="hc-plan-actions"><button class="btn on" onclick="hcNewPlan()">＋ New workout</button><button class="btn hc-builder-button" onclick="hcOpenBuilder()">✦ Workout Builder</button></div>'+
      (plans.length?plans.map(function(p,i){
        const mins=p.duration?esc(p.duration+' min'):'Duration not set';
        return '<button class="hc-plan-card" onclick="hcOpenPlan(\''+p.id+'\')"><span class="hc-plan-card-main"><b>'+esc(p.name||'Untitled workout')+'</b><small>'+mins+' · '+(p.drills||[]).length+' drills</small></span><span class="hc-plan-arrow">›</span></button>';
      }).join(''):'<div class="hc-plan-empty"><b>No workouts yet</b><span>Create a workout and build it with your own drills, or use the Workout Builder.</span><button class="btn on" onclick="hcNewPlan()">Create your first workout</button></div>')+
      '<div class="hc-zero-entry"><button class="btn hc-jarvis-home" onclick="startJarvisWorkout()">New Z.E.R.O. workout</button></div>';
  }
  function hcOpenPlan(id){window.hcWorkoutPlanId=id;render();}
  function hcClosePlan(){window.hcWorkoutPlanId=null;window.hcOpenPlanDrill=null;window.hcWorkoutBuilderMessages=null;hcTrainingMode='drills';tab='drills';render();}
  function hcPlanDetail(id){
    const p=S.workoutPlans.find(function(x){return x.id===id;});
    if(!p){window.hcWorkoutPlanId=null;return hcPlanPage();}
    return hd()+'<button class="btn" onclick="hcClosePlan()">← My&nbsp;Workouts</button>'+
      '<div class="hc-plan-detail-head"><div class="hc-eyebrow">WORKOUT</div><h2>'+esc(p.name)+'</h2><div class="hc-rank-sub">'+(p.duration?esc(p.duration+' minutes')+' · ':'')+(p.drills||[]).length+' drills</div></div>'+
      (p.description&&p.description!=='Your previously saved drills, grouped into a workout so they remain easy to find.'?'<div class="hc-plan-note">'+esc(p.description)+'</div>':'')+
      '<div class="hc-plan-detail-actions"><button class="btn" onclick="hcEditPlan(\''+p.id+'\')">Edit workout</button><button class="btn on" onclick="hcAddPlanDrill(\''+p.id+'\')">＋ Add drill</button></div>'+
      ((p.drills||[]).length?p.drills.map(function(d,i){
        const open=window.hcOpenPlanDrill===d.id;
        return '<article class="hc-plan-drill"><div class="hc-plan-drill-top"><div class="g1"><b>'+esc(d.name||'Untitled drill')+'</b><small>'+(d.duration?esc(d.duration+' min')+' · ':'')+(d.reps?esc(d.reps):'')+'</small></div><button class="hc-icon-button" onclick="hcEditPlanDrill(\''+p.id+'\',\''+d.id+'\')">Edit</button></div>'+
          '<button class="hc-description-toggle" aria-expanded="'+(open?'true':'false')+'" onclick="hcTogglePlanDrill(\''+d.id+'\')">Description <span>'+(open?'⌃':'⌄')+'</span></button>'+
          (open?'<ul class="hc-drill-instructions">'+hcEscLines(d.description)+'</ul>':'')+
          '<div class="hc-plan-drill-actions"><button class="btn hc-small" onclick="hcEditPlanDrill(\''+p.id+'\',\''+d.id+'\')">Edit drill</button><button class="btn hc-small" onclick="hcRemovePlanDrill(\''+p.id+'\',\''+d.id+'\')">Remove</button></div></article>';
      }).join(''):'<div class="hc-plan-empty"><b>No drills in this workout yet</b><span>Add your first drill to start building this session.</span><button class="btn on" onclick="hcAddPlanDrill(\''+p.id+'\')">＋ Add drill</button></div>')+
      '<div class="hc-plan-footer"><button class="btn warn" onclick="hcDeletePlan(\''+p.id+'\')">Delete workout</button></div>';
  }
  function hcNewPlan(){hcPlanForm(null);}
  function hcEditPlan(id){const p=S.workoutPlans.find(function(x){return x.id===id;});if(p)hcPlanForm(p);}
  function hcPlanForm(p){
    const isEdit=!!p;
    document.querySelector('#ov').innerHTML='<div class="sheet hc-editor-sheet"><h2>'+(isEdit?'Edit workout':'New workout')+'</h2><input id="hcPlanName" placeholder="Workout name" value="'+esc(p?p.name:'')+'"><textarea id="hcPlanDescription" rows="2" placeholder="Optional description">'+esc(p?p.description||'':'')+'</textarea><label class="hc-form-label">Estimated duration (optional)</label><input id="hcPlanDuration" type="number" min="1" placeholder="Minutes" value="'+esc(p&&p.duration||'')+'"><div class="row"><button class="btn g1" onclick="cl()">Cancel</button><button class="btn on g1" onclick="hcSavePlan(\''+(p?p.id:'')+'\')">Save workout</button></div></div>';
  }
  function hcSavePlan(id){
    const name=document.querySelector('#hcPlanName').value.trim()||'Untitled workout';
    const description=document.querySelector('#hcPlanDescription').value.trim();
    const raw=document.querySelector('#hcPlanDuration').value;
    const duration=raw?Math.max(1,Number(raw)):null;
    let p=S.workoutPlans.find(function(x){return x.id===id;});
    if(!p){p={id:'plan-'+Date.now(),name:name,description:description,duration:duration,drills:[],createdAt:Date.now()};S.workoutPlans.unshift(p);}
    else Object.assign(p,{name:name,description:description,duration:duration});
    save();cl();window.hcWorkoutPlanId=p.id;render();
  }
  function hcAddPlanDrill(id){hcPlanDrillForm(id,null);}
  function hcEditPlanDrill(planId,drillId){
    const p=S.workoutPlans.find(function(x){return x.id===planId;});const d=p&&(p.drills||[]).find(function(x){return x.id===drillId;});if(p&&d)hcPlanDrillForm(planId,d);
  }
  function hcPlanDrillForm(planId,d){
    document.querySelector('#ov').innerHTML='<div class="sheet hc-editor-sheet"><h2>'+(d?'Edit drill':'Add drill')+'</h2><input id="hcDrillName" placeholder="Drill name" value="'+esc(d?d.name:'')+'"><textarea id="hcDrillDescription" rows="7" placeholder="Starting position, exact movement, how to perform it, reps and coaching points. Use a new line for each bullet.">'+esc(d?d.description:'')+'</textarea><input id="hcDrillDuration" type="number" min="1" placeholder="Duration in minutes (optional)" value="'+esc(d&&d.duration||'')+'"><input id="hcDrillReps" placeholder="Reps or target (optional)" value="'+esc(d&&d.reps||'')+'"><div class="row"><button class="btn g1" onclick="cl()">Cancel</button><button class="btn on g1" onclick="hcSavePlanDrill(\''+planId+'\',\''+(d?d.id:'')+'\')">Save drill</button></div></div>';
  }
  function hcSavePlanDrill(planId,drillId){
    const p=S.workoutPlans.find(function(x){return x.id===planId;});if(!p)return;
    const item={id:drillId||'pd-'+Date.now(),name:document.querySelector('#hcDrillName').value.trim()||'Untitled drill',description:document.querySelector('#hcDrillDescription').value.trim(),duration:Math.max(0,Number(document.querySelector('#hcDrillDuration').value)||0)||null,reps:document.querySelector('#hcDrillReps').value.trim()};
    const old=(p.drills||[]).findIndex(function(x){return x.id===drillId;});
    if(old>=0)p.drills[old]=item;else{if(!Array.isArray(p.drills))p.drills=[];p.drills.push(item);}
    save();cl();window.hcWorkoutPlanId=planId;render();
  }
  function hcRemovePlanDrill(planId,drillId){
    const p=S.workoutPlans.find(function(x){return x.id===planId;});if(!p||!confirm('Remove this drill from the workout?'))return;
    p.drills=p.drills.filter(function(d){return d.id!==drillId;});save();render();
  }
  function hcDeletePlan(id){
    if(!confirm('Delete this workout and its plan?'))return;
    S.workoutPlans=S.workoutPlans.filter(function(p){return p.id!==id;});window.hcWorkoutPlanId=null;save();render();
  }
  function hcTogglePlanDrill(id){window.hcOpenPlanDrill=window.hcOpenPlanDrill===id?null:id;render();}
  function hcOpenBuilder(){
    window.hcWorkoutBuilderMessages=[{role:'assistant',text:'Tell me what you want to improve. You can describe weaknesses, playing style, equipment and how long you have to train. I’ll use that to shape a targeted workout.'}];
    render();
  }
  function hcBuilderPage(){
    const msgs=window.hcWorkoutBuilderMessages||[];
    return hd()+'<div class="hc-chat-head"><button class="btn" onclick="hcCloseBuilder()">← Back</button><div><div class="hc-eyebrow">PERSONALISED TRAINING</div><h2>Workout Builder</h2></div></div>'+
      '<div class="hc-chat-thread">'+msgs.map(function(m){return '<div class="hc-chat-message '+(m.role==='user'?'user':'assistant')+'">'+esc(m.text).replace(/\\n/g,'<br>')+'</div>';}).join('')+
      '<div class="hc-chat-notice">Workout generation needs an AI provider connection. Your messages stay in this builder; no workout is generated until that service is connected.</div></div>'+
      '<form class="hc-chat-composer" onsubmit="event.preventDefault();hcBuilderSend()"><textarea id="hcBuilderInput" rows="2" placeholder="e.g. I shoot worse off the dribble and struggle going left..."></textarea><button class="btn on" type="submit">Send ↑</button></form>';
  }
  function hcBuilderSend(){
    const input=document.querySelector('#hcBuilderInput');const value=input&&input.value.trim();if(!value)return;
    window.hcWorkoutBuilderMessages=window.hcWorkoutBuilderMessages||[];
    window.hcWorkoutBuilderMessages.push({role:'user',text:value});
    window.hcWorkoutBuilderMessages.push({role:'assistant',text:'Got it. I’ve captured that training focus. The AI generation connection still needs to be configured before I can turn this into a personalised workout. You can already create and organise workouts manually in My Workouts.'});
    render();
  }
  function hcCloseBuilder(){window.hcWorkoutBuilderMessages=null;render();}
  PG.drills=hcPlanPage;
  window.hcOpenPlan=hcOpenPlan;window.hcNewPlan=hcNewPlan;window.hcEditPlan=hcEditPlan;window.hcSavePlan=hcSavePlan;
  window.hcClosePlan=hcClosePlan;
  window.hcAddPlanDrill=hcAddPlanDrill;window.hcEditPlanDrill=hcEditPlanDrill;window.hcSavePlanDrill=hcSavePlanDrill;
  window.hcRemovePlanDrill=hcRemovePlanDrill;window.hcDeletePlan=hcDeletePlan;window.hcTogglePlanDrill=hcTogglePlanDrill;
  window.hcOpenBuilder=hcOpenBuilder;window.hcBuilderSend=hcBuilderSend;window.hcCloseBuilder=hcCloseBuilder;

  ensureData();
  render();

  const style = document.createElement('style');
  style.id = 'jarvis-workout-styles';
  style.textContent = ".jarvisDrillSpot{accent-color:var(--g)} #jarvisCommand{min-width:0}\n.hc-live-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0 12px;flex-wrap:wrap}\n.hc-live-title{display:flex;align-items:center;gap:10px;min-width:120px}.hc-live-title h2{font-size:15px;margin:2px 0 0}\n.hc-live-controls{display:flex;gap:5px}.hc-live-controls .btn{padding:9px 10px}\n.hc-live-dot{width:9px;height:9px;border-radius:50%;background:#65717d;flex:none}.hc-live-dot.is-live{background:#39d98a;box-shadow:0 0 12px #39d98a}\n.hc-eyebrow{font-size:9px;font-weight:800;letter-spacing:.13em;color:#82909d}\n.hc-live-score{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:linear-gradient(120deg,#17212a,#10171e);border:1px solid #293641;border-radius:14px;margin-bottom:10px}\n.hc-live-score>div:first-child b{display:block;font-size:17px;margin-top:3px}.hc-live-numbers{display:flex;align-items:baseline;gap:8px}.hc-live-numbers strong{font-size:28px;font-weight:800;letter-spacing:-.04em;font-variant-numeric:tabular-nums}.hc-live-numbers small{color:#ffad6c;font-weight:700}\n.hc-live-chart{background:linear-gradient(160deg,#111820,#0c1218);border:1px solid #26323d;border-radius:16px;padding:7px;box-shadow:0 8px 28px #0004}\n.hc-live-bottom{display:flex;align-items:center;gap:8px;margin-top:10px}.hc-live-bottom .btn{flex:1;padding:12px}.hc-make{border-color:#2f8e67;color:#a6f0c9;background:#143327}.hc-miss{border-color:#98515a;color:#ffb5bc;background:#351b21}.hc-live-total{font-size:11px;color:#84919e;font-variant-numeric:tabular-nums}\n.hc-error{padding:9px 12px;border:1px solid #795d32;background:#2a2113;color:#f2c77c;border-radius:10px;font-size:11px;margin-bottom:8px}\n.hc-page-title,.hc-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0}\n.hc-page-title h2,.hc-section-head h2{font-size:17px;margin:3px 0 0}\n.hc-small{padding:8px 10px!important;font-size:11px!important}\n.hc-drill-row,.hc-history-row{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #29343e}.hc-drill-row:last-child,.hc-history-row:last-child{border-bottom:0}\n.hc-rank-sub{font-size:10px;color:#87939e;margin-top:4px}\n.hc-section{margin-top:18px}.hc-section-head{margin:16px 2px 10px}\n.hc-chart-card{padding:10px}.hc-chart-meta{display:flex;justify-content:space-between;align-items:center;padding:5px 4px 8px}.hc-chart-meta b{font-size:13px}.hc-chart-percent{font-size:25px;font-weight:850;letter-spacing:-.04em;color:#ffad6c;text-align:right;font-variant-numeric:tabular-nums}.hc-chart-percent small{display:block;font-size:10px;color:#8d9aa6;letter-spacing:0;font-weight:600}\n.hc-chart-actions{display:flex;gap:8px;margin-top:10px}.hc-chart-actions .btn{flex:1;padding:11px 8px}\n.hc-rank-row{display:flex;align-items:center;gap:12px;padding:12px 2px;border-bottom:1px solid #28333d}.hc-rank-row:last-child{border:0}.hc-rank-index{font-size:11px;font-weight:800;color:#697783;width:24px;font-variant-numeric:tabular-nums}\n.hc-court-wrap{overflow:hidden;border-radius:11px}.hc-court-wrap svg{border-radius:11px}\n.hc-court-action{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 2px 10px}.hc-court-action span{font-size:11px;color:#aeb8c2;font-weight:650}.hc-court-buttons{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.hc-history-toggle{width:100%;margin:8px 0 2px;padding:13px}.hc-workout-history{margin-top:8px}.hc-history-button{width:100%;background:transparent;border:0;color:var(--tx);text-align:left;cursor:pointer}.hc-history-button small{display:block;color:#87939e;font-size:10px;margin-top:4px}.hc-workout-type{font-size:9px;font-weight:850;letter-spacing:.1em;padding:5px 7px;border-radius:7px}.hc-workout-type.manual{color:#b8d7ff;background:#24405b}.hc-workout-type.jarvis{color:#ffbd8b;background:#4a2a17}.hc-court-buttons{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.hc-history-toggle{width:100%;margin:8px 0 2px;padding:13px}.hc-workout-history{margin-top:8px}.hc-history-button{width:100%;background:transparent;border:0;color:var(--tx);text-align:left;cursor:pointer}.hc-history-button small{display:block;color:#87939e;font-size:10px;margin-top:4px}.hc-workout-type{font-size:9px;font-weight:850;letter-spacing:.1em;padding:5px 7px;border-radius:7px}.hc-workout-type.manual{color:#b8d7ff;background:#24405b}.hc-workout-type.jarvis{color:#ffbd8b;background:#4a2a17}\n.hc-empty{display:flex;align-items:center;justify-content:space-between;gap:10px}\n.hc-main-court{background:linear-gradient(160deg,#141c24,#0e141a)}\n@media(max-width:380px){.hc-live-controls .btn{padding:8px 7px;font-size:10px}.hc-live-title h2{font-size:13px}.hc-live-numbers strong{font-size:24px}.hc-chart-actions .btn{font-size:10px}}\nnav button{white-space:nowrap!important}\n.hc-court-action{display:block;padding:3px 2px 10px}.hc-court-buttons{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;justify-content:stretch;gap:12px;width:100%;margin-top:8px}.hc-court-buttons .btn{width:100%;min-width:0;min-height:40px;white-space:nowrap}.hc-jarvis-home{position:relative;isolation:isolate;overflow:visible!important;white-space:nowrap;border:1px solid #398cff;color:#eaf4ff;background:linear-gradient(135deg,#123b70,#0c2344);box-shadow:0 0 13px #1677ff44,inset 0 1px #ffffff24}.hc-jarvis-home:before{content:'';position:absolute;z-index:-1;inset:-4px;border-radius:14px;background:repeating-conic-gradient(from 0deg,#72c5ff 0deg 1.5deg,transparent 1.5deg 5deg);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));filter:drop-shadow(0 0 3px #2b8fff)}.hc-jarvis-home:after{content:'';position:absolute;z-index:2;top:0;left:0;width:5px;height:5px;border-radius:50%;background:#e4f6ff;box-shadow:0 0 5px 2px #68c4ff,0 0 12px 4px #268cff;offset-path:inset(-4px round 14px);offset-anchor:center;offset-rotate:0deg;animation:hcParticleTravel 3.2s linear infinite;pointer-events:none}.hc-manual-home{background:#1b2630!important;border-color:#43515e!important;color:#e8edf1!important;box-shadow:inset 0 1px #ffffff0b!important}.hc-jarvis-home:active{background:#174c89;box-shadow:0 0 20px #258cff88}.hc-live-chart .hc-court-wrap svg{overflow:visible}\n@keyframes hcParticleTravel{from{offset-distance:0%}to{offset-distance:100%}}\nnav button{transition:color .24s ease,background .24s ease,transform .24s ease,box-shadow .24s ease}nav button.on{animation:hcNavSelect .32s cubic-bezier(.2,.8,.2,1)}nav button.on:before{content:'';position:absolute;left:28%;right:28%;top:auto;bottom:5px;height:2px;border-radius:3px;padding:0;background:var(--g);box-shadow:0 0 9px currentColor;mask:none;-webkit-mask:none;animation:hcNavIndicator .32s cubic-bezier(.2,.8,.2,1)}nav button.on:after{background:radial-gradient(ellipse at 50% 100%,#ff8a3218,transparent 72%)}nav button[data-t=jarvis].on{color:#a9d7ff;background:#1685ff12;text-shadow:0 0 12px #238cff88}nav button[data-t=jarvis].on:before{background:#4da5ff;box-shadow:0 0 9px #258cff,0 0 18px #1677ff88}nav button[data-t=jarvis].on:after{background:radial-gradient(ellipse at 50% 100%,#1685ff25,transparent 72%)}@keyframes hcNavSelect{from{transform:translateY(4px);opacity:.65}to{transform:translateY(0);opacity:1}}@keyframes hcNavIndicator{from{transform:scaleX(.15);opacity:0}to{transform:scaleX(1);opacity:1}}@media(prefers-reduced-motion:reduce){.hc-jarvis-home:after,nav button.on{animation:none!important}}\n@media(max-width:390px){.hc-live-score{padding:10px}.hc-live-numbers strong{font-size:25px}}";
  style.textContent += ".hc-jarvis-home:before{content:'';position:absolute;z-index:2;inset:-4px;border-radius:14px;pointer-events:none;background:radial-gradient(circle at 5% 18%,#8bd4ff 1.6px,transparent 2.2px),radial-gradient(circle at 25% 0%,#72c5ff 1.6px,transparent 2.2px),radial-gradient(circle at 50% 0%,#8bd4ff 1.6px,transparent 2.2px),radial-gradient(circle at 75% 0%,#72c5ff 1.6px,transparent 2.2px),radial-gradient(circle at 95% 18%,#8bd4ff 1.6px,transparent 2.2px),radial-gradient(circle at 100% 50%,#72c5ff 1.6px,transparent 2.2px),radial-gradient(circle at 95% 82%,#8bd4ff 1.6px,transparent 2.2px),radial-gradient(circle at 75% 100%,#72c5ff 1.6px,transparent 2.2px),radial-gradient(circle at 50% 100%,#8bd4ff 1.6px,transparent 2.2px),radial-gradient(circle at 25% 100%,#72c5ff 1.6px,transparent 2.2px),radial-gradient(circle at 5% 82%,#8bd4ff 1.6px,transparent 2.2px),radial-gradient(circle at 0% 50%,#72c5ff 1.6px,transparent 2.2px),radial-gradient(circle at 12% 0%,#72c5ff 1.4px,transparent 2px),radial-gradient(circle at 38% 0%,#8bd4ff 1.4px,transparent 2px),radial-gradient(circle at 62% 0%,#72c5ff 1.4px,transparent 2px),radial-gradient(circle at 88% 0%,#8bd4ff 1.4px,transparent 2px),radial-gradient(circle at 100% 28%,#72c5ff 1.4px,transparent 2px),radial-gradient(circle at 100% 72%,#8bd4ff 1.4px,transparent 2px),radial-gradient(circle at 88% 100%,#72c5ff 1.4px,transparent 2px),radial-gradient(circle at 62% 100%,#8bd4ff 1.4px,transparent 2px),radial-gradient(circle at 38% 100%,#72c5ff 1.4px,transparent 2px),radial-gradient(circle at 12% 100%,#8bd4ff 1.4px,transparent 2px),radial-gradient(circle at 0% 72%,#72c5ff 1.4px,transparent 2px),radial-gradient(circle at 0% 28%,#8bd4ff 1.4px,transparent 2px);filter:drop-shadow(0 0 3px #2b8fff)}\n#navIndicator{position:absolute;z-index:5;bottom:4px;left:0;width:0;height:3px;border-radius:3px;pointer-events:none;transition:left .38s cubic-bezier(.22,.8,.25,1),width .38s cubic-bezier(.22,.8,.25,1),background .2s,box-shadow .2s}nav{position:relative}nav button{z-index:1;transition:color .2s ease,background .2s ease}nav button.on{animation:none!important}nav button.on:before{display:none!important}nav button.on:after{display:none!important}@media(prefers-reduced-motion:reduce){#navIndicator{transition:none!important}.hc-jarvis-home:after{animation:none!important}}";
  style.textContent += ".hc-jarvis-home{border:0!important;outline:0!important;box-shadow:none!important;background:rgba(25,112,214,.18)!important;color:#dceeff!important;border-radius:10px!important}.hc-jarvis-home:before{inset:-7px!important;border:0!important;border-radius:14px!important;background:radial-gradient(circle at 4% 18%,#d7f2ff 1.1px,transparent 2px),radial-gradient(circle at 15% 0%,#68baff 1.8px,transparent 2.7px),radial-gradient(circle at 29% 2%,#9bd8ff 1px,transparent 1.8px),radial-gradient(circle at 43% 0%,#3f9eff 1.5px,transparent 2.4px),radial-gradient(circle at 59% 1%,#e2f6ff 1.2px,transparent 2.1px),radial-gradient(circle at 74% 0%,#579fff 2px,transparent 3px),radial-gradient(circle at 89% 4%,#a9dcff 1.1px,transparent 2px),radial-gradient(circle at 98% 22%,#55aaff 1.7px,transparent 2.6px),radial-gradient(circle at 100% 42%,#d5efff 1px,transparent 1.8px),radial-gradient(circle at 99% 65%,#398dff 2px,transparent 3px),radial-gradient(circle at 94% 84%,#9bd8ff 1.2px,transparent 2px),radial-gradient(circle at 80% 100%,#d9f2ff 1.6px,transparent 2.5px),radial-gradient(circle at 65% 98%,#4b9fff 1px,transparent 1.8px),radial-gradient(circle at 49% 100%,#8bcfff 2px,transparent 3px),radial-gradient(circle at 33% 99%,#e2f6ff 1.1px,transparent 2px),radial-gradient(circle at 17% 100%,#398dff 1.6px,transparent 2.5px),radial-gradient(circle at 2% 82%,#8bcfff 1px,transparent 1.8px),radial-gradient(circle at 0% 57%,#d7f2ff 1.8px,transparent 2.7px),radial-gradient(circle at 7% 38%,#398dff 1px,transparent 1.8px),radial-gradient(circle at 23% 16%,#7bc8ff 1.4px,transparent 2.2px),radial-gradient(circle at 39% 15%,#c8ecff 1px,transparent 1.8px),radial-gradient(circle at 57% 14%,#398dff 1.3px,transparent 2.1px),radial-gradient(circle at 77% 17%,#d7f2ff 1px,transparent 1.8px),radial-gradient(circle at 91% 40%,#7bc8ff 1.2px,transparent 2px),radial-gradient(circle at 86% 80%,#398dff 1px,transparent 1.8px),radial-gradient(circle at 68% 86%,#c8ecff 1.4px,transparent 2.2px),radial-gradient(circle at 45% 88%,#398dff 1px,transparent 1.8px),radial-gradient(circle at 26% 86%,#7bc8ff 1.5px,transparent 2.3px),radial-gradient(circle at 12% 68%,#d7f2ff 1px,transparent 1.8px);filter:drop-shadow(0 0 3px #2b8fff)!important}.hc-jarvis-home:after{display:none!important}@media(prefers-reduced-motion:reduce){.hc-jarvis-home:before{animation:none!important}}";

  style.textContent += "\n.hc-plan-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:8px 0 16px}.hc-plan-actions .btn{min-width:0;padding:12px 8px}.hc-builder-button{border-color:#398cff!important;color:#cce7ff!important;background:linear-gradient(135deg,#102d4d,#142235)!important}.hc-zero-entry{margin-top:22px}.hc-zero-entry .btn{width:100%}.hc-plan-card{width:100%;display:flex;align-items:center;justify-content:space-between;text-align:left;gap:12px;padding:16px;margin:9px 0;border:1px solid #2d3945;border-radius:16px;color:var(--tx);background:linear-gradient(145deg,rgba(25,37,48,.94),rgba(13,20,28,.96));box-shadow:inset 0 1px #ffffff10}.hc-plan-card-main{display:flex;flex-direction:column;gap:5px}.hc-plan-card-main small,.hc-plan-drill-top small{color:var(--mu);font-size:11px}.hc-plan-arrow{font-size:25px;color:#8ba5ba}.hc-plan-empty{display:flex;flex-direction:column;gap:9px;align-items:flex-start;padding:22px 16px;border:1px dashed #394653;border-radius:16px;color:var(--tx);margin-top:12px}.hc-plan-empty span,.hc-plan-note{font-size:12px;line-height:1.5;color:var(--mu)}.hc-plan-detail-head{margin:18px 2px 12px}.hc-plan-detail-head h2{font-size:23px;margin:5px 0}.hc-plan-note{padding:12px;border-radius:12px;background:#18232d;margin-bottom:12px}.hc-plan-detail-actions,.hc-plan-footer{display:flex;gap:8px;margin:12px 0}.hc-plan-detail-actions .btn,.hc-plan-footer .btn{flex:1;min-width:0}.hc-plan-drill{padding:14px;margin:10px 0;border:1px solid #2d3945;border-radius:15px;background:linear-gradient(145deg,#17212a,#10171e)}.hc-plan-drill-top{display:flex;align-items:center;gap:8px}.hc-plan-drill-top b{display:block;font-size:14px}.hc-plan-drill-top small{display:block;margin-top:4px}.hc-icon-button{border:1px solid #394653;border-radius:9px;padding:7px 10px;background:#1b2933;color:var(--tx)}.hc-description-toggle{width:100%;display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding:10px 0 4px;border:0;border-top:1px solid #2d3945;background:transparent;color:#dbe6ef;font-weight:700;text-align:left}.hc-description-toggle span{color:#91a8ba;font-size:17px}.hc-drill-instructions{margin:8px 0 0;padding-left:19px;color:#c0ccd6;font-size:12px;line-height:1.65}.hc-drill-instructions li{padding:2px 0}.hc-plan-drill-actions{display:flex;gap:7px;margin-top:10px}.hc-small{padding:7px 10px!important;font-size:10px!important}.hc-editor-sheet{max-height:88dvh;overflow-y:auto}.hc-editor-sheet input,.hc-editor-sheet textarea{margin:8px 0}.hc-form-label{display:block;color:var(--mu);font-size:11px;margin-top:8px}.hc-chat-head{display:flex;align-items:center;gap:12px;margin:8px 0 14px}.hc-chat-head h2{font-size:19px;margin-top:3px}.hc-chat-thread{min-height:48dvh;max-height:62dvh;overflow-y:auto;padding:8px 2px 14px;display:flex;flex-direction:column;gap:12px}.hc-chat-message{max-width:88%;padding:12px 14px;border-radius:17px;font-size:13px;line-height:1.5;white-space:pre-wrap}.hc-chat-message.assistant{align-self:flex-start;background:#18232d;border:1px solid #2c3a47;border-bottom-left-radius:5px}.hc-chat-message.user{align-self:flex-end;background:#163d64;border:1px solid #28649a;border-bottom-right-radius:5px}.hc-chat-notice{font-size:10px;line-height:1.45;color:#9eabb6;padding:10px 12px;border:1px solid #394653;border-radius:12px;background:#111a22}.hc-chat-composer{position:sticky;bottom:0;display:flex;align-items:flex-end;gap:8px;padding:9px 0 calc(8px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,transparent,#080b0f 18%)}.hc-chat-composer textarea{flex:1;min-width:0;resize:vertical;min-height:48px;max-height:120px;border:1px solid #354553;border-radius:14px;background:#111a22;color:var(--tx);padding:12px;font:inherit}.hc-chat-composer .btn{min-height:46px;padding:10px 14px}@media(max-width:360px){.hc-plan-actions{grid-template-columns:1fr}.hc-plan-detail-actions .btn{font-size:10px;padding:9px 6px}}";

  style.textContent += "\n.hc-page-title .hc-eyebrow{word-spacing:.18em;letter-spacing:.14em}.hc-page-title h2{word-spacing:.2em;letter-spacing:normal}.hc-plan-footer{justify-content:flex-end}.hc-plan-footer .btn{flex:0 1 auto}";
  document.head.appendChild(style);
})();
