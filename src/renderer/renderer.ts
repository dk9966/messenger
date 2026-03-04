interface ElectronAPI {
  platform: string;
  copyToClipboard: (text: string) => void;
  openExternal: (url: string) => void;
  showLinkContextMenu: (linkURL: string) => void;
  onPiPEnter: (callback: () => void) => void;
  onPiPExit: (callback: () => void) => void;
}

const api = (window as unknown as { electronAPI: ElectronAPI }).electronAPI;

const webview = document.getElementById('messenger') as Electron.WebviewTag;
const backBtn = document.getElementById('back') as HTMLButtonElement;
const forwardBtn = document.getElementById('forward') as HTMLButtonElement;
const refreshBtn = document.getElementById('refresh') as HTMLButtonElement;

function isFacebookURL(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === 'www.facebook.com' ||
      parsed.hostname === 'facebook.com' ||
      parsed.hostname === 'www.messenger.com' ||
      parsed.hostname === 'messenger.com'
    );
  } catch {
    return false;
  }
}

function updateNavButtons(): void {
  backBtn.disabled = !webview.canGoBack();
  forwardBtn.disabled = !webview.canGoForward();
}

webview.addEventListener('did-navigate', updateNavButtons);
webview.addEventListener('did-navigate-in-page', updateNavButtons);

backBtn.addEventListener('click', () => {
  if (webview.canGoBack()) {
    webview.goBack();
  }
});

forwardBtn.addEventListener('click', () => {
  if (webview.canGoForward()) {
    webview.goForward();
  }
});

refreshBtn.addEventListener('click', () => {
  webview.reload();
});

webview.addEventListener('dom-ready', () => {
  updateNavButtons();
});

webview.addEventListener('context-menu', (e) => {
  const event = e as Electron.ContextMenuEvent;
  if (event.params.linkURL) {
    api.showLinkContextMenu(event.params.linkURL);
  }
});

webview.addEventListener('new-window', (e) => {
  const event = e as Electron.DidCreateWindowDetails & Event & { url: string };
  e.preventDefault();
  if (event.url && !isFacebookURL(event.url)) {
    api.openExternal(event.url);
  }
});

webview.addEventListener('will-navigate', (e) => {
  const event = e as Electron.WillNavigateEvent;
  if (event.url && !isFacebookURL(event.url)) {
    e.preventDefault();
    api.openExternal(event.url);
  }
});

const PIP_ENTER_SCRIPT = `(function() {
  function findVideos(doc) {
    var videos = Array.from(doc.querySelectorAll('video'));
    try {
      var iframes = Array.from(doc.querySelectorAll('iframe'));
      for (var i = 0; i < iframes.length; i++) {
        try {
          var iframeDoc = iframes[i].contentDocument || iframes[i].contentWindow.document;
          if (iframeDoc) videos = videos.concat(Array.from(iframeDoc.querySelectorAll('video')));
        } catch(e) {}
      }
    } catch(e) {}
    return videos;
  }
  var iframeCount = document.querySelectorAll('iframe').length;
  var canvasCount = document.querySelectorAll('canvas').length;
  var videos = findVideos(document);
  var info = videos.map(function(v) {
    return { paused: v.paused, readyState: v.readyState, src: (v.src || v.currentSrc || '').substring(0, 80), w: v.videoWidth, h: v.videoHeight };
  });
  console.log('[PiP] webview: ' + videos.length + ' video(s), ' + iframeCount + ' iframe(s), ' + canvasCount + ' canvas(es)');
  if (info.length) console.log('[PiP] webview: video info: ' + JSON.stringify(info));
  var playing = videos.find(function(v) { return !v.paused && v.readyState > 0; });
  if (!playing) {
    var any = videos.find(function(v) { return v.readyState > 0; });
    if (any) console.log('[PiP] webview: found video but all paused');
    return 'no-video';
  }
  if (!document.pictureInPictureEnabled) {
    console.log('[PiP] webview: PiP not enabled');
    return 'pip-disabled';
  }
  if (document.pictureInPictureElement) {
    return 'already-pip';
  }
  console.log('[PiP] webview: requesting PiP on ' + playing.videoWidth + 'x' + playing.videoHeight);
  playing.requestPictureInPicture()
    .then(function() { console.log('[PiP] webview: PiP entered'); })
    .catch(function(e) { console.error('[PiP] webview: PiP failed: ' + e.message); });
  return 'requested';
})()`;

const PIP_EXIT_SCRIPT = `(function() {
  if (document.pictureInPictureElement) {
    document.exitPictureInPicture().catch(function() {});
  }
})()`;

api.onPiPEnter(() => {
  console.log('[PiP] renderer: received pip-enter');
  webview.executeJavaScript(PIP_ENTER_SCRIPT, true).then(function(result) {
    console.log('[PiP] renderer: result: ' + result);
  }).catch(function(err) {
    console.error('[PiP] renderer: executeJavaScript failed:', err);
  });
});

api.onPiPExit(() => {
  webview.executeJavaScript(PIP_EXIT_SCRIPT, true);
});
