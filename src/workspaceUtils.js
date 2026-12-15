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
