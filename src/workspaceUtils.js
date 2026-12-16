export const PERSON_EDITABLE_FIELDS = Object.freeze([
  "full_name",
  "gender",
  "congregation",
  "training_term_or_desire",
  "current_contact_status",
  "writing_status",
  "responsible_elder_name",
  "responsible_elder_contacted",
  "responsible_elder_contact_date",
  "responsible_elder_feedback",
]);

export const PERSON_GENDER_OPTIONS = Object.freeze(["弟兄", "姊妹", "未提供"]);

export function validatePersonEditForm(form) {
  if (!form.full_name?.trim()) return "請輸入姓名。";
  if (form.gender && !PERSON_GENDER_OPTIONS.includes(form.gender)) {
    return "性別選項無效，請重新選擇。";
  }
  if (!["", "true", "false"].includes(form.responsible_elder_contacted)) {
    return "長老聯絡狀態無效，請重新選擇。";
  }
  if (form.responsible_elder_contact_date) {
    const date = new Date(`${form.responsible_elder_contact_date}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== form.responsible_elder_contact_date) {
      return "請輸入有效的長老聯絡日期。";
    }
  }
  return "";
}

export function buildPersonUpdatePayload(form) {
  return {
    full_name: form.full_name.trim(),
    gender: form.gender || null,
    congregation: form.congregation.trim() || null,
    training_term_or_desire: form.training_term_or_desire.trim() || null,
    current_contact_status: form.current_contact_status.trim() || null,
    writing_status: form.writing_status.trim() || null,
    responsible_elder_name: form.responsible_elder_name.trim() || null,
    responsible_elder_contacted: form.responsible_elder_contacted === ""
      ? null
      : form.responsible_elder_contacted === "true",
    responsible_elder_contact_date: form.responsible_elder_contact_date || null,
    responsible_elder_feedback: form.responsible_elder_feedback.trim() || null,
  };
}

export const PRIVATE_EDITABLE_FIELDS = Object.freeze([
  "phone",
  "line_id",
  "general_notes",
  "past_status_notes",
  "contact_restrictions",
]);

export function buildPrivateDataPayload(form) {
  return {
    phone: form.phone.trim() || null,
    line_id: form.line_id.trim() || null,
    general_notes: form.general_notes.trim() || null,
    past_status_notes: form.past_status_notes.trim() || null,
    contact_restrictions: form.contact_restrictions.trim() || null,
  };
}

export function buildPrivateDataInsertPayload(personId, form) {
  return {
    person_id: personId,
    ...buildPrivateDataPayload(form),
  };
}

export const WEEKLY_UPDATE_EDITABLE_FIELDS = Object.freeze([
  "week_start_date",
  "week_label",
  "contact_status",
  "progress_summary",
  "notes",
]);

export function validateWeeklyUpdateForm(form) {
  if (!form.week_start_date) return "請選擇週起始日。";
  const date = new Date(`${form.week_start_date}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== form.week_start_date) {
    return "請輸入有效的週起始日。";
  }
  return "";
}

export function buildWeeklyUpdatePayload(form) {
  return {
    week_start_date: form.week_start_date,
    week_label: form.week_label.trim() || null,
    contact_status: form.contact_status.trim() || null,
    progress_summary: form.progress_summary.trim() || null,
    notes: form.notes.trim() || null,
  };
}

export function filterAndSortPeople({
  people,
  regions,
  assignments,
  assigneeNames,
  search = "",
  regionId = "",
  stage = "",
  assigneeId = "",
  status = "active",
  sortBy = "name",
}) {
  const regionNames = new Map(regions.map((region) => [region.id, region.name]));
  const assignmentsByPerson = new Map();

  for (const assignment of assignments) {
    const personAssignments = assignmentsByPerson.get(assignment.person_id) || [];
    personAssignments.push(assignment);
    assignmentsByPerson.set(assignment.person_id, personAssignments);
  }

  const query = search.trim().toLocaleLowerCase("zh-TW");
  const filtered = people.filter((person) => {
    if (regionId && person.region_id !== regionId) return false;
    if (stage && (person.current_stage || "") !== stage) return false;
    if (status !== "all" && person.is_active !== (status === "active")) {
      return false;
    }

    const personAssignments = assignmentsByPerson.get(person.id) || [];
    if (assigneeId === "unassigned" && personAssignments.length > 0) {
      return false;
    }
    if (
      assigneeId &&
      assigneeId !== "unassigned" &&
      !personAssignments.some((assignment) => assignment.student_user_id === assigneeId)
    ) {
      return false;
    }

    if (!query) return true;

    const assignedNames = personAssignments
      .map((assignment) => assigneeNames[assignment.student_user_id])
      .filter(Boolean);
    const searchable = [
      person.full_name,
      person.legacy_code,
      person.congregation,
      person.training_term_or_desire,
      person.responsible_elder_name,
      person.current_stage,
      person.current_contact_status,
      regionNames.get(person.region_id),
      ...assignedNames,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("zh-TW");

    return searchable.includes(query);
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === "stage") {
      return (a.current_stage || "").localeCompare(b.current_stage || "", "zh-TW") ||
        (a.full_name || "").localeCompare(b.full_name || "", "zh-TW");
    }

    if (sortBy === "updated") {
      return (b.updated_at || "").localeCompare(a.updated_at || "") ||
        (a.full_name || "").localeCompare(b.full_name || "", "zh-TW");
    }

    return (a.full_name || "").localeCompare(b.full_name || "", "zh-TW");
  });
}
