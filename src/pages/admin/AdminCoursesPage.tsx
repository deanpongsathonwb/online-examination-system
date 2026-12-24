import { useMemo, useState } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { Select } from '../../components/forms/Select';
import { Textarea } from '../../components/forms/Textarea';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useUiStore } from '../../stores/ui.store';
import type { Course } from '../../types/domain.types';

export default function AdminCoursesPage() {
  const courses = useAppStore((s) => s.courses);
  const categories = useAppStore((s) => s.categories);
  const allUsers = useAppStore((s) => s.users);
  const teachers = useMemo(() => allUsers.filter((u) => u.role === 'teacher'), [allUsers]);
  const addCourse = useAppStore((s) => s.addCourse);
  const updateCourse = useAppStore((s) => s.updateCourse);
  const deleteCourse = useAppStore((s) => s.deleteCourse);
  const addCategory = useAppStore((s) => s.addCategory);
  const deleteCategory = useAppStore((s) => s.deleteCategory);
  const pushToast = useUiStore((s) => s.pushToast);

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? '');

  const [newCatName, setNewCatName] = useState('');
  const [deleteCourseId, setDeleteCourseId] = useState<string | null>(null);
  const [deleteCategoryId, setDeleteCategoryId] = useState<string | null>(null);

  const openCreateCourse = () => {
    setEditingCourse(null);
    setCode('');
    setName('');
    setDescription('');
    setCategoryId(categories[0]?.id ?? '');
    setTeacherId(teachers[0]?.id ?? '');
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCode(c.code);
    setName(c.name);
    setDescription(c.description);
    setCategoryId(c.categoryId);
    setTeacherId(c.teacherId);
    setCourseModalOpen(true);
  };

  const handleSaveCourse = () => {
    if (!code.trim() || !name.trim()) return;
    if (editingCourse) {
      updateCourse(editingCourse.id, {
        code: code.trim(),
        name: name.trim(),
        description: description.trim(),
        categoryId,
        teacherId,
      });
    } else {
      addCourse({
        code: code.trim(),
        name: name.trim(),
        description: description.trim(),
        categoryId,
        teacherId,
      });
    }
    setCourseModalOpen(false);
    pushToast('success', UI.common.saveChanges);
  };

  const handleAddCategory = () => {
    if (!newCatName.trim()) return;
    addCategory({ name: newCatName.trim(), description: newCatName.trim() });
    setNewCatName('');
    pushToast('success', UI.common.saveChanges);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Courses Table */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">{UI.admin.courses.title}</h2>
            <Button variant="primary" size="sm" className="w-full sm:w-auto" onClick={openCreateCourse}>
              <AppIcon name="plus" className="w-4 h-4" />
              <span>{UI.admin.courses.addCourse}</span>
            </Button>
          </div>

          <div className="md:hidden space-y-3">
            {courses.map((c) => {
              const cat = categories.find((x) => x.id === c.categoryId);
              const tch = teachers.find((t) => t.id === c.teacherId);
              return (
                <Card key={c.id} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-blue-700 tabular-nums">{c.code}</span>
                      <Badge variant="neutral">{cat?.name}</Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" aria-label={UI.common.edit} onClick={() => openEditCourse(c)}>
                        <AppIcon name="edit" className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label={UI.common.delete} onClick={() => setDeleteCourseId(c.id)}>
                        <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 leading-snug">{c.name}</p>
                  <p className="text-xs text-slate-500 leading-snug">{tch?.fullName}</p>
                </Card>
              );
            })}
          </div>

          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[15%]" />
                  <col className="w-[33%] xl:w-[31%]" />
                  <col className="hidden xl:table-column xl:w-[20%]" />
                  <col className="w-[34%] xl:w-[20%]" />
                  <col className="w-[18%] xl:w-[14%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.admin.courses.courseCode}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.admin.courses.courseName}</th>
                    <th className="px-4 py-3 whitespace-nowrap hidden xl:table-cell">{UI.admin.courses.category}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{UI.admin.courses.assignedTeacher}</th>
                    <th className="px-4 py-3 whitespace-nowrap text-right">{UI.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {courses.map((c) => {
                    const cat = categories.find((x) => x.id === c.categoryId);
                    const tch = teachers.find((t) => t.id === c.teacherId);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-blue-700 whitespace-nowrap tabular-nums">{c.code}</td>
                        <td className="px-4 py-3 font-medium text-slate-900 leading-snug">{c.name}</td>
                        <td className="px-4 py-3 hidden xl:table-cell">
                          <Badge variant="neutral">{cat?.name}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600 leading-snug">{tch?.fullName}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={UI.common.edit}
                              onClick={() => openEditCourse(c)}
                            >
                              <AppIcon name="edit" className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={UI.common.delete}
                              onClick={() => setDeleteCourseId(c.id)}
                            >
                              <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Categories Management */}
        <div className="space-y-4">
          <Card className="space-y-4">
            <h3 className="text-base font-bold text-slate-900">{UI.admin.courses.category}</h3>
            <div className="flex gap-2">
              <input
                autoComplete="off"
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder={UI.admin.courses.categoryName}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <Button variant="primary" size="sm" onClick={handleAddCategory}>
                <AppIcon name="plus" className="w-4 h-4" />
              </Button>
            </div>
            <div className="divide-y divide-slate-200">
              {categories.map((cat) => (
                <div key={cat.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-800">{cat.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteCategoryId(cat.id)}
                    aria-label={UI.common.delete}
                  >
                    <AppIcon name="trash" className="w-4 h-4 text-rose-500" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? UI.admin.courses.editCourse : UI.admin.courses.addCourse}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.courses.courseCode}
              </label>
              <input
                autoComplete="off"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.courses.courseName}
              </label>
              <input
                autoComplete="off"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.courses.category}
              </label>
              <Select
                value={categoryId}
                onChange={setCategoryId}
                options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
              />
            </div>
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.courses.assignedTeacher}
              </label>
              <Select
                value={teacherId}
                onChange={setTeacherId}
                options={teachers.map((t) => ({ value: t.id, label: t.fullName }))}
              />
            </div>
          </div>

          <div>
            <label className="inline-block text-sm font-medium text-slate-700 mb-1">
              {UI.teacher.builder.descriptionLabel}
            </label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setCourseModalOpen(false)}>
              {UI.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleSaveCourse}>
              {UI.common.save}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteCourseId !== null}
        title={UI.common.confirmDeleteTitle}
        message={UI.common.confirmDeleteMessage}
        variant="danger"
        onConfirm={() => {
          if (deleteCourseId) deleteCourse(deleteCourseId);
          setDeleteCourseId(null);
        }}
        onCancel={() => setDeleteCourseId(null)}
      />

      <ConfirmDialog
        open={deleteCategoryId !== null}
        title={UI.common.confirmDeleteTitle}
        message={UI.common.confirmDeleteMessage}
        variant="danger"
        onConfirm={() => {
          if (deleteCategoryId) deleteCategory(deleteCategoryId);
          setDeleteCategoryId(null);
        }}
        onCancel={() => setDeleteCategoryId(null)}
      />
    </div>
  );
}
