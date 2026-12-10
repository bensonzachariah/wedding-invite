const opening = document.querySelector('#opening');
const entrance = opening.querySelector('button');
const churchFront = opening.querySelector('.gate-exterior');
const main = document.querySelector('#invitation-content');
const invitationTitle = main.querySelector('h1');
const portrait = main.querySelector('.hero-art');
const replay = document.querySelector('.replay');
const music = document.querySelector('.soundtrack');
const musicToggle = document.querySelector('.music-toggle');
music.volume = 0.48;

function revealInvitation() {
  opening.hidden = true;
  opening.classList.remove('in-transit');
  main.inert = false;
  document.body.classList.remove('opening-active');
  musicToggle.hidden = false;
  invitationTitle.focus({ preventScroll: true });
}

function openInvitation() {
  if (opening.inert) return;
  opening.inert = true;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    revealInvitation();
    if (!music.muted) playMusic();
    return;
  }

  opening.classList.add('in-transit');
  const door = churchFront.getAnimations().find(animation => animation.animationName === 'approach-door');
  const camera = portrait.getAnimations().find(animation => animation.animationName === 'approach-couple');
  if (!music.muted) startEntranceMusic(door);
  if (camera) camera.finished.then(revealInvitation, revealInvitation);
  else revealInvitation();
}

function startEntranceMusic(door) {
  if (!door) {
    playMusic();
    return;
  }

  // Start silently on the tap so browser autoplay policies still allow the soundtrack.
  music.muted = true;
  music.play().catch(() => {});

  const start = () => {
    music.currentTime = 0;
    music.muted = false;
    playMusic();
  };
  door.finished.then(start, start);
}

function showOpening(focusEntrance = false) {
  opening.hidden = false;
  opening.inert = false;
  main.inert = true;
  music.pause();
  musicToggle.hidden = true;
  document.querySelector('.gate-sound').textContent = music.muted ? 'Sound off' : '♫  Sound on';
  document.body.classList.add('opening-active');
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (focusEntrance) entrance.focus({ preventScroll: true });
}

function setMusicMuted(muted) {
  music.muted = muted;
  const label = muted ? 'Unmute music' : 'Mute music';
  musicToggle.dataset.muted = String(muted);
  musicToggle.setAttribute('aria-label', label);
  musicToggle.title = label;
}

async function playMusic() {
  try {
    await music.play();
  } catch {
    if ((opening.hidden || opening.inert) && music.paused) setMusicMuted(true);
  }
}

entrance.addEventListener('click', openInvitation);
replay.addEventListener('click', () => {
  if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
  showOpening(true);
});
musicToggle.addEventListener('click', () => {
  setMusicMuted(!music.muted);
  if (!music.muted && music.paused && !music.ended) playMusic();
});
replay.hidden = false;

if (window.location.hash) {
  setMusicMuted(true);
  musicToggle.hidden = false;
} else {
  showOpening();
}

const countdown = document.querySelector('.countdown');
const ceremonyTime = Date.parse(document.querySelector('.event-time').dateTime);
const units = [["days", 86400], ["hours", 3600], ["minutes", 60], ["seconds", 1]];
let countdownTimer;

function updateCountdown() {
  let remaining = Math.max(0, Math.ceil((ceremonyTime - Date.now()) / 1000));
  countdown.hidden = remaining === 0;
  if (countdown.hidden) {
    clearInterval(countdownTimer);
    return;
  }
  for (const [unit, seconds] of units) {
    countdown.querySelector(`[data-unit="${unit}"]`).textContent = String(Math.floor(remaining / seconds)).padStart(2, '0');
    remaining %= seconds;
  }
}

updateCountdown();
if (!countdown.hidden) countdownTimer = setInterval(updateCountdown, 1000);

const progress = document.querySelector('.reading-progress span');
function updateProgress() {
  const distance = document.documentElement.scrollHeight - window.innerHeight;
  progress.style.width = `${distance > 0 ? Math.min(100, Math.max(0, window.scrollY / distance * 100)) : 0}%`;
}
window.addEventListener('scroll', updateProgress, { passive: true });
window.addEventListener('resize', updateProgress);
updateProgress();

const form = document.querySelector('.wish-form');
const nameInput = document.querySelector('#guest-name');
const messageInput = document.querySelector('#guest-message');
const count = document.querySelector('.character-count');
const status = document.querySelector('.wish-status');
const wishList = document.querySelector('.wish-list');
const empty = document.querySelector('.wish-empty');
const more = document.querySelector('.show-wishes');
const storageKey = 'benson-shareen-wishes';
const pageSize = 6;
let wishes = [];
let visibleCount = pageSize;
let sharedGuestbook = false;

function renderWishes() {
  wishList.replaceChildren();
  for (const { name, message } of wishes.slice(0, visibleCount)) {
    const card = document.createElement('li');
    const quote = document.createElement('p');
    quote.textContent = `“${message}”`;
    const byline = document.createElement('cite');
    byline.textContent = name;
    card.append(quote, byline);
    wishList.append(card);
  }
  empty.hidden = wishes.length > 0;
  more.hidden = wishes.length <= visibleCount;
  updateProgress();
}

async function loadWishes() {
  try {
    if (window.location.protocol !== 'file:') {
      const response = await fetch('./api/wishes', { cache: 'no-store' });
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        wishes = await response.json();
        sharedGuestbook = true;
      } else if (response.status !== 404 && !response.ok) {
        throw new Error('Guestbook unavailable');
      }
    }

    if (!sharedGuestbook) {
      wishes = JSON.parse(localStorage.getItem(storageKey) || '[]');
      status.textContent = 'Wishes in this preview are saved on this device.';
    }
    empty.textContent = 'Be the first to leave a blessing.';
    form.hidden = false;
    renderWishes();
  } catch {
    empty.textContent = 'The guestbook is temporarily unavailable.';
  }
}

messageInput.addEventListener('input', () => {
  count.textContent = `${messageInput.value.length} / ${messageInput.maxLength}`;
});
more.addEventListener('click', () => {
  const firstNewWish = visibleCount;
  visibleCount += pageSize;
  renderWishes();
  const nextWish = wishList.children[firstNewWish];
  nextWish.tabIndex = -1;
  nextWish.focus();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const wish = { name: nameInput.value.trim(), message: messageInput.value.trim() };
  if (!wish.name || !wish.message) {
    status.textContent = 'Please enter your name and a blessing.';
    (wish.name ? messageInput : nameInput).focus();
    return;
  }

  const submit = form.querySelector('button');
  submit.disabled = true;
  status.textContent = 'Saving your blessing…';
  try {
    if (sharedGuestbook) {
      const response = await fetch('./api/wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(wish),
      });
      if (!response.ok) throw new Error('Could not save wish');
      wishes = await response.json();
      status.textContent = 'Thank you. Your blessing has been added to the guestbook.';
    } else {
      const savedWishes = JSON.parse(localStorage.getItem(storageKey) || '[]');
      localStorage.setItem(storageKey, JSON.stringify([wish, ...savedWishes]));
      wishes = [wish, ...savedWishes];
      status.textContent = 'Your blessing was saved on this device.';
    }
    form.reset();
    count.textContent = '0 / 400';
    renderWishes();
  } catch {
    status.textContent = 'Your blessing could not be saved. Please try again.';
  } finally {
    submit.disabled = false;
  }
});

loadWishes();
