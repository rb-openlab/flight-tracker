/* The parts of the screen that Walk the Earth and Live a life share: the wardrobe, what you see while you play, the big map, street photographs and the sheet. Runs before the game itself. */
document.getElementById('app').insertAdjacentHTML('beforeend', `<section class="maker" id="maker" hidden><a class="all glass" href="../"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>All games</a><button class="mine glass" data-saves aria-label="Your account"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/></svg></button>
  <div class="pick glass">
    <h1 class="title">${document.title}</h1>
    <div class="seg" role="tablist" id="tabs"><button role="tab" data-tab="you" aria-selected="true">You</button><button role="tab" data-tab="wear" aria-selected="false">Clothes</button><button role="tab" data-tab="car" aria-selected="false">Car</button><button role="tab" data-tab="place" aria-selected="false">Place</button><button role="tab" data-tab="setup" aria-selected="false">World</button></div>
    <div class="pane scroll" id="tab-you">
      <input class="input" id="name" maxlength="24" placeholder="Your name" aria-label="Your name" autocomplete="off">
      <div class="group" data-grown><span class="label">Body</span><div class="seg" id="body" role="group"><button data-v="m">Man</button><button data-v="f">Woman</button></div></div>
      <div class="group" data-grown><span class="label">Person</span><div class="faces" id="heads" role="group"></div></div>
      <div class="group" data-grown><span class="label">Skin</span><div class="sw" data-part="skin"></div></div>
      <div class="group" data-grown><span class="label">Hairstyle</span><div class="chips" id="cuts"></div></div>
      <div class="group" data-grown><span class="label">Hair colour</span><div class="sw" data-part="hair"></div></div>
      <div class="group" id="lifeRow" hidden><span class="label">Your life</span><p id="lifeSay" style="padding:0 8px"></p></div><div class="slide" id="ageRow"><label class="label" for="age">Age</label><span class="label" id="ageN"></span><input type="range" id="age" min="19" max="80" step="1"></div><div class="slide" data-grown><label class="label" for="height">Height</label><span class="label" id="heightN"></span><input type="range" id="height" min="1.45" max="2.05" step="0.01"></div>
      <div class="slide" data-grown><label class="label" for="build">Build</label><span class="label" id="buildN"></span><input type="range" id="build" min="0.88" max="1.22" step="0.01"></div>
    </div>
    <div class="pane scroll" id="tab-wear" hidden>
      <div class="seg" id="wearKind" role="group" aria-label="What to change"><button data-v="outfit">Outfit</button><button data-v="colours">Colours</button></div>
      <div class="group" id="outfitRow"><span class="label" id="outfitN" aria-live="polite"></span><div class="outfits" id="outfits" role="group" aria-label="Outfit"></div><p class="label" id="outfitNo" hidden>This person's scarf and clothes are one piece. Choose another person under You to change outfits.</p></div>
      <div class="group" data-colours><span class="label">Top</span><div class="sw" data-part="top"></div></div>
      <div class="group" data-colours><span class="label">Trousers or skirt</span><div class="sw" data-part="bottom"></div></div>
      <div class="group" data-colours><span class="label">Shoes</span><div class="sw" data-part="shoes"></div></div>
      <div><button class="quiet" id="shuffle">Surprise me</button></div>
    </div>
    <div class="pane scroll" id="tab-car" hidden>
      <div class="group"><span class="label">Your car</span><div class="chips wrap" id="models" role="group"></div></div>
      <div class="group"><span class="label">Paint</span><div class="sw" id="paints"></div></div>
      <p class="label" id="specs" style="padding:0 8px"></p>
    </div>
    <div class="pane" id="tab-place" hidden><button class="quiet" id="openMap">Choose on the map</button><input class="input" id="find" type="search" placeholder="Address, place or coordinates" aria-label="Find a place" autocomplete="off" enterkeyhint="search"><ul class="list" id="places" role="listbox" aria-label="Places"></ul></div>
    <div class="pane scroll" id="tab-setup" hidden>
      <div class="group"><span class="label">Time of day</span><div class="seg" id="light" role="group"><button data-v="live">Now</button><button data-v="day">Day</button><button data-v="sunset">Sunset</button><button data-v="night">Night</button></div></div>
      <div class="group"><span class="label">Weather</span><div class="seg" id="air" role="group"><button data-v="live">Real</button><button data-v="clear">Clear</button><button data-v="cloud">Cloudy</button><button data-v="rain">Rain</button></div></div>
      <div class="group" id="modeRow"><span class="label">How to play</span><div class="seg" id="mode" role="group"><button data-v="life">Live a life</button><button data-v="free">Just explore</button></div><span class="label" id="modeNote"></span></div>
      <div class="group" id="adultRow"><span class="label">Adult stories</span><div class="seg" id="adult" role="group"><button data-v="no">Off</button><button data-v="yes">On</button></div><span class="label">Nightlife, sex, drink, drugs, violence and strong language in the story of an adult. Told in words, never shown.</span></div>
      <div class="group"><span class="label">Photographed cities</span><div class="seg" id="real" role="group"><button data-v="yes">Show</button><button data-v="no">Hide</button></div><input class="input" id="key" type="password" placeholder="Your Google Maps key or Cesium token" aria-label="Your own Google Maps key or Cesium ion token" autocomplete="off" spellcheck="false"><span class="label" id="keyNote"></span></div>
      <div class="group"><span class="label">People and cars</span><div class="seg" id="busy" role="group"><button data-v="yes">Show</button><button data-v="no">Hide</button></div></div>
      <p class="label" style="padding:0 8px"><button id="creditsBtn" style="text-decoration:underline">Credits</button></p>
    </div>
  </div>
  <div class="start glass"><p><b id="sumName"></b><span class="label" id="sumPlace"></span></p><button class="go" id="go">Walk</button></div>
</section>
<section class="play" id="play" hidden>
  <canvas id="hud" aria-hidden="true"></canvas><p class="source" id="source"></p>
  <div class="top"><button class="where glass lens" id="whereBtn" aria-expanded="false" aria-controls="sky" aria-label="Time and weather"><b id="whereA"></b><span class="label" id="whereB"></span></button>
    <div class="tools"><button class="round glass lens" id="tTravel" aria-label="Open the map and go anywhere"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.500 6 3.500 9s-.5 6-3.500 9c-3-3-3.500-6-3.500-9S9 6 12 3z"/></svg></button><button class="round glass lens" id="tLife" aria-label="Your life"><svg viewBox="0 0 24 24"><path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0112 7.500 4.300 4.300 0 0119.500 10c0 5.400-7.500 10-7.500 10z"/></svg></button><button class="round glass lens" id="tReal" aria-label="See a real photograph of this street"><svg viewBox="0 0 24 24"><path d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button><button class="round glass lens" id="tFolk" aria-label="People you know"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 2.500-6.500 6.500-6.500s6.500 2.500 6.500 6.500M16 5a3.500 3.500 0 010 6.500M18 14c2.500.7 3.700 2.800 3.700 6"/></svg></button><button class="round glass lens" id="tPass" aria-label="Passport"><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M9 17h6"/></svg></button><button class="round glass lens" id="tLook" aria-label="Change your look"><svg viewBox="0 0 24 24"><path d="M8 4l4 2 4-2 5 4-2.500 3L17 10v10H7V10l-1.500 1L3 8z"/></svg></button><button class="round glass lens" id="tPhoto" aria-label="Take a photo"><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg></button><button class="round glass lens" id="pause" aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg></button></div></div>
  <div class="skyp glass" id="sky" hidden><div><b id="skyA"></b><span class="label" id="skyB"></span></div>
    <input type="range" id="hour" min="0" max="23.98" step="0.02" aria-label="Time of day">
    <div class="chips wrap" id="pace" role="group" aria-label="Speed of time"><button class="chip" data-v="now">Now</button><button class="chip" data-v="1">Real speed</button><button class="chip" data-v="60">An hour a minute</button><button class="chip" data-v="1440">A day a minute</button><button class="chip" data-v="0">Stop the sun</button></div>
    <div class="chips wrap" id="airs" role="group" aria-label="Weather"><button class="chip" data-v="live">Real weather</button><button class="chip" data-v="clear">Clear</button><button class="chip" data-v="cloud">Cloudy</button><button class="chip" data-v="rain">Rain</button><button class="chip" data-v="storm">Storm</button><button class="chip" data-v="snow">Snow</button><button class="chip" data-v="fog">Fog</button></div>
    <div class="chips wrap" id="powers" role="group" aria-label="Powers" hidden><button class="chip" data-v="still">Freeze everybody</button><button class="chip" data-v="earth">Earth gravity</button><button class="chip" data-v="moon">Moon gravity</button><button class="chip" data-v="none">No gravity</button><button class="chip" data-v="universe">Leave the Earth</button></div></div>
  <div class="dash glass lens" aria-live="off"><p><b id="speedN">0</b><span class="label">km/h</span></p><div><span class="label"><span id="gearW">Gear</span> <span id="gearN">1</span><span id="hand" hidden>, handbrake</span></span><i id="revs"></i></div></div>
  <div class="job glass lens" id="task" hidden><div id="taskIn"></div><button class="chip" id="taskOff">Give up</button></div>
  <div class="job glass lens" id="job" hidden><b id="jobA"></b><span class="label" id="jobB"></span></div>
  <div class="self"><button class="grow glass lens" id="grow" hidden>Next birthday</button><button class="life glass lens" id="life" aria-label="Your life"></button></div>
  <button class="map glass lens" id="tMap" aria-label="Open the big map"><canvas id="map" aria-hidden="true"></canvas><svg class="icon" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg></button>
  <div class="baby glass lens" id="baby" role="group" aria-label="What you can do" hidden></div>
  <div class="prompt glass lens" id="prompt" hidden><div><b id="promptA"></b><span class="label" id="promptB"></span></div><button class="go" id="act"></button></div>
  <div class="talk glass lens" id="talk" role="group" aria-label="Conversation" hidden><div><b id="talkA"></b><span class="label" id="talkB"></span></div><p id="talkSay" aria-live="polite"></p><div class="chips wrap" id="talkDo"></div></div>
  <div class="touch glass lens" id="stick" aria-label="Walk"><i></i></div><div class="thumbs"><button class="glass lens onfoot" id="tRun" aria-pressed="false">Run</button><button class="glass lens onfoot" id="tJump">Jump</button><button class="glass lens incar" id="tView">View</button><button class="glass lens incar" id="tHand">Brake</button><button class="glass lens" id="tCar">Car</button></div>
</section>
<section class="atlas day" id="atlas" role="dialog" aria-modal="true" aria-label="Map" hidden>
  <div id="atlasMap"></div><p class="label" id="atlasWait">Opening the map</p>
  <div class="seek glass"><input class="input" id="atlasFind" type="search" placeholder="Address, place or coordinates" aria-label="Find a place" autocomplete="off" enterkeyhint="search"><ul class="list" id="atlasList" aria-label="Places"></ul></div>
  <div class="tools"><button class="round glass" id="atlasPhoto" aria-label="Satellite picture" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5"/></svg></button><button class="round glass" id="atlasHome" aria-label="Show where I am"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button><button class="round glass" id="atlasClose" aria-label="Close the map"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="spot glass" id="spot" hidden><div><b id="spotA"></b><span class="label" id="spotB"></span></div><div class="rowb"><button class="go" id="spotGo">Stand here</button><button class="quiet" id="spotNo">Clear</button></div></div>
  <p class="hint glass label">Choose any spot to stand there</p>
</section>
<section class="street" id="street" role="dialog" aria-modal="true" aria-label="Real photograph of this street" hidden>
  <canvas id="streetView" aria-label="Drag to look around"></canvas><img id="streetFlat" alt="Photograph of this street" hidden><p class="label" id="streetWait">Loading the photograph</p>
  <div class="tools"><button class="round glass" id="streetClose" aria-label="Back to the game"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="steps glass"><button class="go" id="streetOn">Step forward</button><button class="quiet" id="streetBack">Step back</button></div><p class="label" id="streetInfo"></p>
</section>
<div class="toast glass" id="toast" role="status"></div>
<div class="sheet" id="sheet" hidden><div class="glass" id="sheetIn" role="dialog" aria-modal="true"></div></div>`);
