import { createFileRoute } from '@tanstack/react-router';
import { useAppState } from '../context/AppStateContext';
import { Check, RotateCcw, UserPlus, Users } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, Input, Select, Toast } from '../components/ui';
import {
  AllergenKey,
  DietPreferenceKey,
  FamilyMemberProfile,
  FamilyMemberRole,
  HealthGoalMode,
  UserProfilePreferences,
} from '../types/ingredient';

interface ProfilePageProps {
  profile: UserProfilePreferences;
  familyMembers: FamilyMemberProfile[];
  activeMember: FamilyMemberProfile;
  onSelectFamilyMember: (memberId: string) => void;
  onAddFamilyMember: (name: string, role: FamilyMemberRole) => void;
  onToggleAllergy: (key: AllergenKey) => void;
  onToggleDiet: (key: DietPreferenceKey) => void;
  onSetHealthGoal: (goal: HealthGoalMode) => void;
  onReset: () => void;
}

const ALLERGEN_KEYS: AllergenKey[] = [
  'nuts',
  'peanuts',
  'lactose',
  'gluten',
  'soy',
  'sesame',
  'sulfites',
  'mustard',
];

const DIET_KEYS: DietPreferenceKey[] = [
  'vegetarian',
  'vegan',
  'jain',
  'glutenFree',
  'lactoseFree',
  'nutFree',
  'lowSugar',
  'lowSodium',
];

const GOAL_KEYS: HealthGoalMode[] = ['balanced', 'weightLoss', 'diabetic', 'kids', 'gym'];

function ProfilePage({
  profile,
  familyMembers,
  activeMember,
  onSelectFamilyMember,
  onAddFamilyMember,
  onToggleAllergy,
  onToggleDiet,
  onSetHealthGoal,
  onReset,
}: ProfilePageProps) {
  const { t } = useTranslation();
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<FamilyMemberRole>('custom');

  const showSaved = () => {
    setToastMsg(t('profile.savedToast'));
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  const handleAddMember = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddFamilyMember(newName.trim(), newRole);
    setNewName('');
    showSaved();
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-10 sm:px-6 lg:py-12">
      <Toast
        message={toastMsg}
        tone="success"
        onDismiss={() => setToastMsg(null)}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
            {t('profile.title')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t('profile.subtitle')}
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            onReset();
            showSaved();
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{t('profile.resetBtn')}</span>
        </Button>
      </div>

      {/* Family Profiles Switcher */}
      <Card className="p-6" data-testid="family-profiles-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-primary/10 text-primary">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
                {t('extras.familyTitle')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t('extras.familyDesc')}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          {familyMembers.map((member) => {
            const selected = member.id === activeMember.id;
            return (
              <button
                key={member.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  onSelectFamilyMember(member.id);
                  showSaved();
                }}
                data-testid={`family-member-tab-${member.id}`}
                className={`cursor-pointer rounded-full border px-4 py-2 text-left text-xs font-semibold transition-all active:scale-[0.97] ${
                  selected
                    ? 'bg-gradient-brand border-transparent text-white shadow-[0_6px_18px_-6px_hsl(160_84%_39%/0.45)]'
                    : 'border-border bg-muted/60 text-foreground hover:bg-muted'
                }`}
              >
                <span>{member.name}</span>
                <span
                  className={`ml-2 font-mono text-[10px] ${
                    selected ? 'text-white/80' : 'text-muted-foreground'
                  }`}
                >
                  {member.allergies.length + member.diets.length}
                </span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleAddMember} className="mt-4 flex flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-64">
            <Input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('extras.addMemberPlaceholder')}
              aria-label={t('extras.addMemberPlaceholder')}
              className="h-10 text-xs"
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Member profile preset"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as FamilyMemberRole)}
              className="h-10 text-xs"
            >
              <option value="adult">Adult</option>
              <option value="child">Child</option>
              <option value="elderly">Elderly</option>
              <option value="diabetic">Diabetic Care</option>
              <option value="custom">Custom</option>
            </Select>
          </div>
          <Button type="submit" variant="secondary" size="sm" disabled={!newName.trim()}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('extras.addMemberBtn')}</span>
          </Button>
        </form>
      </Card>

      {/* Health Goal Mode */}
      <Card className="p-6">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {t('result.healthGoalLabel')}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {GOAL_KEYS.map((goal) => {
            const active = (profile.healthGoal || 'balanced') === goal;
            return (
              <button
                key={goal}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onSetHealthGoal(goal);
                  showSaved();
                }}
                className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-ring ${
                  active
                    ? 'bg-gradient-brand border-transparent text-white shadow-[0_6px_18px_-6px_hsl(160_84%_39%/0.45)]'
                    : 'border-border bg-muted/60 text-foreground hover:bg-muted'
                }`}
              >
                {t(`goals.${goal}`)}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Allergies Grid */}
      <Card className="p-6">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {t('profile.allergiesTitle')}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ALLERGEN_KEYS.map((key) => {
            const active = profile.allergies.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onToggleAllergy(key);
                  showSaved();
                }}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-[12px] border px-4 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  active
                    ? 'border-primary/40 bg-primary/10 text-foreground'
                    : 'border-border bg-muted/40 text-foreground hover:bg-muted'
                }`}
              >
                <span>{t(`profile.allergenLabels.${key}`)}</span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Diet Preferences Grid */}
      <Card className="p-6">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {t('profile.dietsTitle')}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DIET_KEYS.map((key) => {
            const active = profile.diets.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onToggleDiet(key);
                  showSaved();
                }}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-[12px] border px-4 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  active
                    ? 'border-primary/40 bg-primary/10 text-foreground'
                    : 'border-border bg-muted/40 text-foreground hover:bg-muted'
                }`}
              >
                <span>{t(`profile.dietLabels.${key}`)}</span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Active Summary */}
      <Card className="p-6">
        <h2 className="font-display text-base font-bold text-foreground">
          {t('profile.previewTitle')}
        </h2>
        {profile.allergies.length === 0 && profile.diets.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {t('profile.previewEmpty')}
          </p>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {[
              t(`goals.${profile.healthGoal || 'balanced'}`),
              ...profile.allergies.map((k) => t(`profile.allergenLabels.${k}`)),
              ...profile.diets.map((k) => t(`profile.dietLabels.${k}`)),
            ].join(' · ')}
          </p>
        )}
      </Card>
    </div>
  );
}

export const Route = createFileRoute('/profile')({
  head: () => ({
    meta: [
      { title: 'Allergy and diet profile | LabelSense' },
      { name: 'description', content: 'Set allergies, diet preferences and health goals for you and your family for personalised alerts.' },
      { property: 'og:title', content: 'Allergy and diet profile | LabelSense' },
      { property: 'og:description', content: 'Set allergies, diet preferences and health goals for you and your family for personalised alerts.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: ProfilePageRoute,
});

function ProfilePageRoute() {
  const s = useAppState();
  return (
    <ProfilePage
      profile={s.profile}
      familyMembers={s.familyMembers}
      activeMember={s.activeMember}
      onSelectFamilyMember={s.selectFamilyMember}
      onAddFamilyMember={s.addFamilyMember}
      onToggleAllergy={s.toggleAllergy}
      onToggleDiet={s.toggleDiet}
      onSetHealthGoal={s.setHealthGoal}
      onReset={s.resetProfile}
    />
  );
}
