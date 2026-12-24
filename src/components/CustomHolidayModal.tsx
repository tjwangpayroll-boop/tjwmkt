import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { HolidayCategory, JohorHoliday, createId } from '../types/marketing';

interface CustomHolidayModalProps {
  isOpen: boolean;
  defaultDate?: string;
  onClose: () => void;
  onSave: (holiday: JohorHoliday) => void;
}

const CATEGORY_OPTIONS: Array<{
  value: HolidayCategory;
  label: string;
  defaultCriteria: string;
}> = [
  { value: 'festival', label: 'Festival (Amber)', defaultCriteria: 'Festival' },
  { value: 'public_holiday', label: 'Public Holiday (Amber)', defaultCriteria: 'Public Holiday' },
  {
    value: 'johor_state',
    label: 'Johor State Holiday (Blue)',
    defaultCriteria: 'Public Holiday',
  },
  {
    value: 'custom',
    label: 'Company Milestone / Special Day',
    defaultCriteria: 'Company Event',
  },
];

const QUICK_SUGGESTIONS: Array<{ name: string; date: string; category: HolidayCategory }> = [
  { name: "Mother's Day", date: '2027-05-09', category: 'festival' },
  { name: 'Dragon Boat Festival', date: '2027-06-09', category: 'festival' },
  { name: "Father's Day", date: '2027-06-20', category: 'festival' },
  { name: 'Mid-Autumn Festival', date: '2027-09-15', category: 'festival' },
];

export const CustomHolidayModal: React.FC<CustomHolidayModalProps> = ({
  isOpen,
  defaultDate,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [category, setCategory] = useState<HolidayCategory>('festival');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setDate(defaultDate || new Date().toISOString().slice(0, 10));
    setCategory('festival');
    setValidationError('');
  }, [isOpen, defaultDate]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setValidationError('Please enter a holiday or festival name.');
      return;
    }
    if (!date) {
      setValidationError('Please select a date.');
      return;
    }

    const matchedCategory = CATEGORY_OPTIONS.find((opt) => opt.value === category);
    onSave({
      id: createId('ch'),
      date,
      name: name.trim(),
      category,
      suggestedCriteria: matchedCategory?.defaultCriteria || 'Festival',
      isCustom: true,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-holiday-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="custom-holiday-modal-title" className="text-base font-semibold text-[#0F294A]">
              Add Custom Holiday / Festival
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Add non-gazetted festivals, wishing dates, or TJW company milestones.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-6">
            {validationError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {validationError}
              </div>
            )}

            <div>
              <span className="block text-xs font-medium text-slate-500 mb-1.5">
                Quick-fill common 2027 dates
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      setName(item.name);
                      setDate(item.date);
                      setCategory(item.category);
                      setValidationError('');
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#1D5B9B] hover:bg-white hover:text-[#0F294A] transition-colors"
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Holiday / Festival Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mid-Autumn Festival, TJW Anniversary"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as HolidayCategory)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5 rounded-b-lg">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors"
            >
              Add to Calendar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
