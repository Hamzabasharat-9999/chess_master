import { useMemo, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { AVATARS, COACHES, SKILL_LEVELS, getCoachById } from './coachData';
import { AvatarSvg, CoachPortrait } from './avatarsAndCoaches';
import './OnboardingModal.css';

const ADJECTIVES = ['Golden', 'Royal', 'Swift', 'Silent', 'Tactical', 'Obsidian', 'Velvet', 'Grand', 'Clever', 'Iron'];
const NOUNS = ['Knight', 'Gambit', 'Rook', 'King', 'Bishop', 'Endgame', 'Tactician', 'Castle', 'Queen', 'Master'];

function buildSuggestions(seed = 0) {
  const list = [];
  for (let i = 0; i < 5; i += 1) {
    const adj = ADJECTIVES[(seed * 3 + i * 2) % ADJECTIVES.length];
    const noun = NOUNS[(seed * 5 + i * 3) % NOUNS.length];
    const num = 10 + ((seed * 17 + i * 23) % 89);
    list.push(`${adj}${noun}${num}`);
  }
  return list;
}

function validateUsername(value) {
  const clean = value.trim();
  if (clean.length < 3) return 'Username must be at least 3 characters.';
  if (clean.length > 22) return 'Username must be 22 characters or fewer.';
  if (!/^[a-zA-Z0-9_ -]+$/.test(clean)) {
    return 'Use only letters, numbers, spaces, hyphens, or underscores.';
  }
  return '';
}

export default function OnboardingModal({
  isOpen,
  user,
  profile,
  isEditing = false,
  onClose,
  onComplete,
}) {
  const [step, setStep] = useState(1);
  const [username, setUsername] = useState(
    () => profile?.displayName || profile?.name || user?.name || ''
  );
  const [avatarId, setAvatarId] = useState(() => profile?.avatarId || 'king');
  const [skillLevel, setSkillLevel] = useState(() => profile?.skillLevel || 'basics');
  const [coachId, setCoachId] = useState(() => profile?.coachId || 'david');
  const [suggestionSeed, setSuggestionSeed] = useState(1);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const suggestions = useMemo(() => buildSuggestions(suggestionSeed), [suggestionSeed]);
  const usernameError = validateUsername(username);
  const selectedCoach = getCoachById(coachId);

  if (!isOpen) return null;

  const handleFinish = async () => {
    if (usernameError || saving) return;
    setSaving(true);
    setSaveError('');

    const cleanName = username.trim();
    const skillMeta = SKILL_LEVELS.find((s) => s.id === skillLevel) || SKILL_LEVELS[1];
    const shouldSetStarterElo = !isEditing && Number(profile?.totalGamesPlayed || 0) === 0;

    const payload = {
      name: cleanName,
      displayName: cleanName,
      avatarId,
      skillLevel,
      coachId,
      onboardingCompleted: true,
      ...(shouldSetStarterElo ? { elo: skillMeta.starterElo } : {}),
    };

    try {
      localStorage.setItem(
        `chessMaster_onboarding_${user?.uid || 'local'}`,
        JSON.stringify(payload)
      );
      localStorage.setItem('chessMaster_onboarding', JSON.stringify(payload));
    } catch {
      // Ignore storage errors.
    }

    try {
      if (user?.uid && !user?.isGuest) {
        await setDoc(doc(db, 'users', user.uid), payload, { merge: true });
      }
      onComplete?.(payload);
    } catch (err) {
      console.error('Could not save onboarding preferences:', err);
      setSaveError('Saved locally, but Firestore sync failed. You can still continue.');
      onComplete?.(payload);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="onb-backdrop" role="dialog" aria-modal="true" aria-labelledby="onb-title">
      <section className="onb-modal">
        <header className="onb-header">
          <div>
            <span className="onb-kicker">
              STEP {step} OF 3 · {isEditing ? 'UPDATE PROFILE & COACH' : 'WELCOME TO CHESS MASTER'}
            </span>
            <h2 id="onb-title">
              {step === 1
                ? 'Choose Your Identity'
                : step === 2
                  ? 'What is your chess experience?'
                  : 'Pick Your Personal Coach'}
            </h2>
          </div>

          {isEditing && onClose && (
            <button type="button" className="onb-close" onClick={onClose} aria-label="Close">
              ×
            </button>
          )}
        </header>

        <div className="onb-progress-track">
          <div className="onb-progress-fill" style={{ width: `${(step / 3) * 100}%` }} />
        </div>

        <div className="onb-body">
          {/* STEP 1: USERNAME & 10 SVG AVATARS */}
          {step === 1 && (
            <div className="onb-step">
              <div className="onb-identity-preview">
                <AvatarSvg avatarId={avatarId} size={62} />
                <div className="onb-username-box">
                  <label htmlFor="onb-username">Choose a username</label>
                  <input
                    id="onb-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g., GoldenKnight42"
                    maxLength={22}
                  />
                  {usernameError ? (
                    <small className="onb-error">{usernameError}</small>
                  ) : (
                    <small className="onb-ok">✓ Username format looks great</small>
                  )}
                </div>
              </div>

              <div className="onb-suggestions-row">
                <span className="onb-label">Quick suggestions:</span>
                <div className="onb-chips">
                  {suggestions.map((nameOption) => (
                    <button
                      key={nameOption}
                      type="button"
                      className="onb-chip"
                      onClick={() => setUsername(nameOption)}
                    >
                      {nameOption}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="onb-chip onb-chip-refresh"
                    onClick={() => setSuggestionSeed((s) => s + 1)}
                    title="More ideas"
                  >
                    ↻
                  </button>
                </div>
              </div>

              <span className="onb-label">Select your avatar (10 choices):</span>
              <div className="onb-avatar-grid">
                {AVATARS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`onb-avatar-tile ${avatarId === item.id ? 'selected' : ''}`}
                    onClick={() => setAvatarId(item.id)}
                  >
                    <AvatarSvg avatarId={item.id} size={46} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* STEP 2: SKILL LEVEL */}
          {step === 2 && (
            <div className="onb-skill-grid">
              {SKILL_LEVELS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  className={`onb-skill-card ${skillLevel === tier.id ? 'selected' : ''}`}
                  onClick={() => setSkillLevel(tier.id)}
                >
                  <span className="onb-skill-icon">{tier.icon}</span>
                  <div className="onb-skill-copy">
                    <strong>{tier.title}</strong>
                    <p>{tier.subtitle}</p>
                  </div>
                  <span className="onb-skill-badge">{tier.eloBadge}</span>
                </button>
              ))}
            </div>
          )}

          {/* STEP 3: COACH ROSTER + LIVE SPEECH BUBBLE */}
          {step === 3 && (
            <div className="onb-step">
              <div className="onb-speech-banner">
                <CoachPortrait coachId={selectedCoach.id} size={62} />
                <div className="onb-speech-bubble">
                  <div className="onb-speech-meta">
                    <strong>{selectedCoach.name}</strong>
                    <span>{selectedCoach.role}</span>
                  </div>
                  <p>&ldquo;{selectedCoach.greeting}&rdquo;</p>
                </div>
              </div>

              <div className="onb-coach-grid">
                {COACHES.map((coach) => (
                  <button
                    key={coach.id}
                    type="button"
                    className={`onb-coach-card ${coachId === coach.id ? 'selected' : ''}`}
                    onClick={() => setCoachId(coach.id)}
                  >
                    <CoachPortrait coachId={coach.id} size={46} />
                    <strong>{coach.name}</strong>
                    <small>{coach.role.split(' ')[0]}</small>
                  </button>
                ))}
              </div>

              {saveError && <p className="onb-error">{saveError}</p>}
            </div>
          )}
        </div>

        <footer className="onb-footer">
          {step > 1 ? (
            <button
              type="button"
              className="onb-btn-secondary"
              onClick={() => setStep((s) => s - 1)}
              disabled={saving}
            >
              ← Back
            </button>
          ) : (
            <span className="onb-foot-note">You can change these anytime in Profile or Settings.</span>
          )}

          {step < 3 ? (
            <button
              type="button"
              className="onb-btn-primary"
              disabled={step === 1 && Boolean(usernameError)}
              onClick={() => setStep((s) => s + 1)}
            >
              Continue →
            </button>
          ) : (
            <button
              type="button"
              className="onb-btn-primary"
              disabled={saving}
              onClick={handleFinish}
            >
              {saving ? 'Saving…' : isEditing ? 'Save Changes ✓' : 'Enter My Arena →'}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
