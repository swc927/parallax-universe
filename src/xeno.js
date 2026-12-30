// Fictional marine ecosystems. The two oceans are illustrative dive sites.
export const alienSpecies = {
  veilray: { world: 'trappiste', name: 'Aurora veilray', length: 4.7, pace: 1.08 },
  glassfin: { world: 'trappiste', name: 'Prism glassfin', length: 2.5, pace: 1.47 },
  crown: { world: 'trappiste', name: 'Crown glider', length: 3.2, pace: 0.72 },
  sail: { world: 'proximab', name: 'Solar sailfish', length: 4.4, pace: 1.34 },
  ember: { world: 'proximab', name: 'Ember eel', length: 3.6, pace: 0.94 },
  orchid: { world: 'proximab', name: 'Orchid dart', length: 2.1, pace: 1.67 },
};
export const homeSea = (a) => alienSpecies[a.kind]?.world || 'earth';
