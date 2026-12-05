import TaskList from '../../tasks/TaskList';

// The project Tasks tab renders the SAME workspace as the standalone Tasks page
// (Table / Board / Calendar / Gantt, filters, saved views, custom fields,
// subtasks, optimistic updates, archived view), just scoped to this project via
// `projectId`. This keeps the two task surfaces identical and means the in-project
// tab inherits every workspace feature for free. Task create/update/delete still
// flow through the shared taskService, so the backend 2do.tech sync is unaffected.

const TasksTab = ({ project, onSilentRefresh }) => {
  // min-h gives the embedded workspace (a flex-1 column) a height to fill so the
  // Board / Calendar / Gantt views don't collapse inside the normal page flow.
  // onMutate uses a SILENT project refresh so a task change updates the Overview
  // stats without blanking the page (the workspace manages its own task list).
  return (
    <div className="flex min-h-[70vh] flex-col">
      <TaskList projectId={project.id} embedded onMutate={onSilentRefresh} />
    </div>
  );
};

export default TasksTab;
