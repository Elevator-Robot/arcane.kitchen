import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { RecipeDraft } from '../utils/recipeDrafts';

const SECTION_HEADINGS = [
  'recipe-essentials-heading',
  'recipe-ingredients-heading',
  'recipe-method-heading',
];

export default function RecipeReadiness({
  draft,
  hasPhoto,
}: {
  draft: RecipeDraft;
  hasPhoto: boolean;
}) {
  const navigationRef = useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = useState(0);
  const hasName = Boolean(draft.name.trim());
  const hasIngredients = draft.ingredients.some((i) => i.name.trim());
  const hasMethod = draft.instructions.some((step) => step.trim());
  const items = [
    {
      label: 'Essentials',
      done: hasName && hasPhoto,
      detail:
        hasName && hasPhoto
          ? 'Name and photo added'
          : hasName
            ? 'Photo needed'
            : hasPhoto
              ? 'Name needed'
              : 'Name and photo needed',
      section: 'recipe-essentials-section',
      field: hasName && !hasPhoto ? 'recipe-photo-input' : 'recipe-name',
    },
    {
      label: 'Ingredients',
      done: hasIngredients,
      detail: hasIngredients ? 'Ingredients added' : 'Ingredient needed',
      section: 'recipe-ingredients-section',
      field: 'recipe-ingredient-0',
    },
    {
      label: 'Method',
      done: hasMethod,
      detail: hasMethod ? 'Method added' : 'Step needed',
      section: 'recipe-method-section',
      field: 'recipe-step-0',
    },
  ];

  useEffect(() => {
    const root = navigationRef.current?.closest('.ak-workspace-scroll');
    const fields = root?.querySelector('.ak-editor-fields');
    if (!root || !fields) return;
    const updateCurrentSection = () => {
      const threshold = root.getBoundingClientRect().top + 72;
      let current = 0;
      SECTION_HEADINGS.forEach((id, index) => {
        const heading = document.getElementById(id);
        if (heading && heading.getBoundingClientRect().top <= threshold)
          current = index;
      });
      if (
        root.scrollHeight > root.clientHeight &&
        root.scrollTop + root.clientHeight >= root.scrollHeight - 2
      )
        current = SECTION_HEADINGS.length - 1;
      setActiveSection(current);
    };
    const followFieldFocus = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const index = SECTION_HEADINGS.findIndex((id) =>
        document.getElementById(id)?.closest('section')?.contains(target)
      );
      if (index >= 0) setActiveSection(index);
    };
    updateCurrentSection();
    root.addEventListener('scroll', updateCurrentSection, { passive: true });
    fields.addEventListener('focusin', followFieldFocus);
    window.addEventListener('resize', updateCurrentSection);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateCurrentSection);
    observer?.observe(fields);
    return () => {
      root.removeEventListener('scroll', updateCurrentSection);
      fields.removeEventListener('focusin', followFieldFocus);
      window.removeEventListener('resize', updateCurrentSection);
      observer?.disconnect();
    };
  }, []);

  return (
    <nav
      ref={navigationRef}
      className="ak-recipe-readiness ak-editor-navigation"
      aria-label="Recipe sections"
    >
      <p className="sr-only">
        {[hasName, hasPhoto, hasIngredients, hasMethod].filter(Boolean).length}{' '}
        of 4 requirements complete.
      </p>
      <ol className="ak-readiness-items" role="list">
        {items.map((item, index) => (
          <li
            key={item.label}
            className={`ak-readiness-step ${item.done ? 'is-ready' : ''}`}
          >
            <button
              type="button"
              className="ak-step-link"
              aria-controls={item.section}
              aria-current={activeSection === index ? 'step' : undefined}
              aria-label={`${item.label}: ${item.detail.toLowerCase()}. Go to section.`}
              data-heading={SECTION_HEADINGS[index]}
              onClick={() => {
                setActiveSection(index);
                const field = document.getElementById(item.field);
                const target =
                  field ?? document.getElementById(SECTION_HEADINGS[index]);
                target?.scrollIntoView({
                  behavior: window.matchMedia(
                    '(prefers-reduced-motion: reduce)'
                  ).matches
                    ? 'auto'
                    : 'smooth',
                  block: 'start',
                });
                field?.focus({ preventScroll: true });
              }}
            >
              <span className="ak-readiness-marker" aria-hidden="true">
                {item.done ? <Check size={14} aria-hidden="true" /> : index + 1}
              </span>
              <span className="ak-step-label">
                <span>{item.label}</span>
                <span className="ak-readiness-status">{item.detail}</span>
              </span>
            </button>
            {index < items.length - 1 && (
              <span className="ak-step-connector" aria-hidden="true">
                <ChevronDown size={14} />
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
