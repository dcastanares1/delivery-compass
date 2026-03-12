import "./style.css";
import { supabase } from "./supabaseClient";

type ProjectType = "Staff Augmentation" | "Time & Materials" | "Fixed Time and Fixed Price";

interface Portfolio {
  id: number;
  name: string;
  client: string;
}

interface Project {
  id: number;
  name: string;
  type: ProjectType;
  portfolioId: number;
}

interface ProjectTeamMember {
  id: number;
  projectId: number;
  employeeName: string;
  mercerRole: string;
  billable: "Yes" | "No";
  teamAllocationPct: number; // 0–100
  sowAllocationPct: number; // 0–100
  rate: number; // hourly or daily
}

type SectionKey = "overview" | "admin-portfolios" | "admin-projects" | "portfolio-details" | "project-details";

let portfolios: Portfolio[] = [];
let projects: Project[] = [];
let selectedPortfolioId: number | null = null;
let selectedProjectId: number | null = null;
let activeSection: SectionKey = "admin-portfolios";

let portfolioIdCounter = 1;
let projectIdCounter = 1;
let teamMemberIdCounter = 1;

let projectTeamMembers: ProjectTeamMember[] = [];

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Main container #app not found");
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { className?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (options.className) el.className = options.className;
  if (options.text) el.textContent = options.text;
  return el;
}

function render() {
  app.innerHTML = "";

  const shell = createElement("div", { className: "app-shell" });
  const sidebar = renderSidebar();
  const mainArea = renderMainArea();

  shell.appendChild(sidebar);
  shell.appendChild(mainArea);

  app.appendChild(shell);

  // On first render with empty state, try to load from Supabase
  if (portfolios.length === 0 && projects.length === 0) {
    void hydrateFromSupabase();
  }
}

async function hydrateFromSupabase() {
  const [{ data: portfoliosData }, { data: projectsData }, { data: teamData }] = await Promise.all([
    supabase.from("portfolios").select("id, name, client").order("id", { ascending: true }),
    supabase
      .from("projects")
      .select("id, name, type, portfolio_id")
      .order("id", { ascending: true }),
    supabase
      .from("project_team_members")
      .select(
        "id, project_id, employee_name, mercer_role, billable, team_allocation_pct, sow_allocation_pct, rate",
      )
      .order("id", { ascending: true }),
  ]);

  portfolios =
    portfoliosData?.map((row) => ({
      id: row.id,
      name: row.name,
      client: row.client,
    })) ?? [];

  projects =
    projectsData?.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type as ProjectType,
      portfolioId: row.portfolio_id,
    })) ?? [];

  projectTeamMembers =
    teamData?.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      employeeName: row.employee_name,
      mercerRole: row.mercer_role,
      billable: row.billable as "Yes" | "No",
      teamAllocationPct: row.team_allocation_pct,
      sowAllocationPct: row.sow_allocation_pct,
      rate: row.rate,
    })) ?? [];

  portfolioIdCounter = portfolios.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  projectIdCounter = projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  teamMemberIdCounter = projectTeamMembers.reduce((max, m) => Math.max(max, m.id), 0) + 1;

  if (selectedPortfolioId == null && portfolios.length > 0) {
    selectedPortfolioId = portfolios[0].id;
  }

  app.innerHTML = "";
  const shell = createElement("div", { className: "app-shell" });
  const sidebar = renderSidebar();
  const mainArea = renderMainArea();
  shell.appendChild(sidebar);
  shell.appendChild(mainArea);
  app.appendChild(shell);
}

function renderSidebar(): HTMLElement {
  const sidebar = createElement("aside", { className: "sidebar" });

  const logo = createElement("div", { className: "sidebar-logo" });
  const logoMark = createElement("div", { className: "logo-mark" });
  const logoText = createElement("div", { className: "logo-text", text: "Delivery Compass" });
  logo.appendChild(logoMark);
  logo.appendChild(logoText);

  const nav = createElement("nav", { className: "sidebar-nav" });

  const overviewBtn = createElement("button", {
    className:
      "sidebar-nav-item" + (activeSection === "overview" ? " sidebar-nav-item-active" : ""),
    text: "Overview",
  }) as HTMLButtonElement;
  overviewBtn.type = "button";
  overviewBtn.addEventListener("click", () => {
    activeSection = "overview";
    selectedPortfolioId = portfolios[0]?.id ?? null;
    selectedProjectId = null;
    render();
  });
  nav.appendChild(overviewBtn);

  // Admin section for CRUD screens
  const adminLabel = createElement("div", { className: "sidebar-nav-label", text: "Admin" });
  nav.appendChild(adminLabel);

  const portfoliosAdminBtn = createElement("button", {
    className:
      "sidebar-nav-item" + (activeSection === "admin-portfolios" ? " sidebar-nav-item-active" : ""),
    text: "Portfolios",
  }) as HTMLButtonElement;
  portfoliosAdminBtn.type = "button";
  portfoliosAdminBtn.addEventListener("click", () => {
    activeSection = "admin-portfolios";
    render();
  });
  nav.appendChild(portfoliosAdminBtn);

  const projectsAdminBtn = createElement("button", {
    className:
      "sidebar-nav-item" + (activeSection === "admin-projects" ? " sidebar-nav-item-active" : ""),
    text: "Projects",
  }) as HTMLButtonElement;
  projectsAdminBtn.type = "button";
  projectsAdminBtn.addEventListener("click", () => {
    activeSection = "admin-projects";
    render();
  });
  nav.appendChild(projectsAdminBtn);

  // Dynamic tree: portfolios and projects (navigation)
  if (portfolios.length > 0) {
    const treeLabel = createElement("div", {
      className: "sidebar-nav-label sidebar-nav-label-muted",
      text: "Portfolios",
    });
    nav.appendChild(treeLabel);
  }

  portfolios.forEach((portfolio) => {
    const isPortfolioActive =
      (activeSection === "portfolio-details" && selectedPortfolioId === portfolio.id) ||
      (activeSection === "project-details" &&
        selectedProjectId != null &&
        projects.some((p) => p.id === selectedProjectId && p.portfolioId === portfolio.id));

    const portfolioBtn = createElement("button", {
      className:
        "sidebar-nav-item sidebar-nav-item-portfolio" +
        (isPortfolioActive ? " sidebar-nav-item-active" : ""),
      text: `${portfolio.name} - ${portfolio.client}`,
    }) as HTMLButtonElement;
    portfolioBtn.type = "button";
    portfolioBtn.addEventListener("click", () => {
      selectedPortfolioId = portfolio.id;
      selectedProjectId = null;
      activeSection = "portfolio-details";
      render();
    });
    nav.appendChild(portfolioBtn);

    const relatedProjects = projects.filter((p) => p.portfolioId === portfolio.id);
    relatedProjects.forEach((project) => {
      const projectBtn = createElement("button", {
        className:
          "sidebar-nav-item sidebar-nav-item-project" +
          (activeSection === "project-details" && selectedProjectId === project.id
            ? " sidebar-nav-item-active"
            : ""),
        text: project.name,
      }) as HTMLButtonElement;
      projectBtn.type = "button";
      projectBtn.addEventListener("click", () => {
        selectedPortfolioId = portfolio.id;
        selectedProjectId = project.id;
        activeSection = "project-details";
        render();
      });
      nav.appendChild(projectBtn);
    });
  });

  sidebar.appendChild(logo);
  sidebar.appendChild(nav);

  const footer = createElement("div", { className: "sidebar-footer", text: "v0.1 · Draft" });
  sidebar.appendChild(footer);

  return sidebar;
}

function renderMainArea(): HTMLElement {
  const main = createElement("div", { className: "main-area" });

  const header = createElement("header", { className: "main-header" });
  const titleText =
    activeSection === "overview"
      ? "Overview"
      : activeSection === "admin-portfolios"
        ? "Admin · Portfolios"
        : activeSection === "admin-projects"
          ? "Admin · Projects"
          : activeSection === "portfolio-details"
            ? "Portfolio details"
            : activeSection === "project-details"
              ? "Project details"
              : "";
  const subtitleText =
    activeSection === "overview"
      ? "Coming soon: delivery health and status metrics."
      : activeSection === "admin-portfolios"
        ? "Create and manage portfolios."
        : activeSection === "admin-projects"
          ? "Create and manage projects for a selected portfolio."
          : activeSection === "portfolio-details"
            ? "Quick view of the selected portfolio and its projects."
            : activeSection === "project-details"
              ? "Quick view of the selected project in its portfolio."
              : "";
  const title = createElement("h1", { text: titleText });
  const subtitle = createElement("p", { className: "main-header-subtitle", text: subtitleText });
  header.appendChild(title);
  header.appendChild(subtitle);

  main.appendChild(header);

  if (activeSection === "overview") {
    const placeholder = createElement("div", { className: "panel overview-placeholder" });
    placeholder.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "Here we'll show a summary of your portfolios, projects, and key risks.",
      }),
    );
    main.appendChild(placeholder);
    return main;
  }

  if (activeSection === "portfolio-details") {
    main.appendChild(renderPortfolioDetails());
    return main;
  }

  if (activeSection === "project-details") {
    main.appendChild(renderProjectDetails());
    return main;
  }

  if (activeSection === "admin-portfolios") {
    const panel = createElement("div", { className: "panel panel-full" });
    panel.appendChild(renderPortfoliosSection());
    main.appendChild(panel);
    return main;
  }

  if (activeSection === "admin-projects") {
    const panel = createElement("div", { className: "panel panel-full" });
    panel.appendChild(renderProjectsSection());
    main.appendChild(panel);
    return main;
  }

  return main;
}

function renderPortfolioDetails(): HTMLElement {
  const card = createElement("div", { className: "panel" });

  if (selectedPortfolioId == null) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "No portfolio selected. Go to Admin > Portfolios to create or select one, then open Portfolio details.",
      }),
    );
    return card;
  }

  const portfolio = portfolios.find((p) => p.id === selectedPortfolioId);

  if (!portfolio) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "The selected portfolio no longer exists.",
      }),
    );
    return card;
  }

  const header = createElement("div", { className: "panel-header" });
  header.appendChild(
    createElement("h2", { text: `${portfolio.name} - ${portfolio.client}` }),
  );
  card.appendChild(header);

  const projectsHeading = createElement("h3", {
    className: "panel-section-title",
    text: "Projects",
  });
  card.appendChild(projectsHeading);

  const related = projects.filter((p) => p.portfolioId === portfolio.id);

  if (related.length === 0) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "This portfolio has no projects yet. Add them in Admin > Projects.",
      }),
    );
    return card;
  }

  const list = createElement("div", { className: "list" });
  related.forEach((project) => {
    const item = createElement("div", {
      className:
        "list-item" + (project.id === selectedProjectId ? " selected" : ""),
    });

    const main = createElement("div", { className: "list-item-main" });
    main.appendChild(
      createElement("div", {
        className: "list-item-title",
        text: project.name,
      }),
    );

    const actions = createElement("div", { className: "list-item-actions" });
    const viewBtn = createElement("button", {
      className: "btn ghost small",
      text: "Open project details",
    }) as HTMLButtonElement;
    viewBtn.type = "button";
    viewBtn.addEventListener("click", () => {
      selectedProjectId = project.id;
      activeSection = "project-details";
      render();
    });
    actions.appendChild(viewBtn);

    item.appendChild(main);
    item.appendChild(actions);
    list.appendChild(item);
  });
  card.appendChild(list);

  return card;
}

function renderProjectDetails(): HTMLElement {
  const card = createElement("div", { className: "panel" });

  if (selectedProjectId == null) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "No project selected. Choose one from the Projects list or Portfolio details.",
      }),
    );
    return card;
  }

  const project = projects.find((p) => p.id === selectedProjectId);

  if (!project) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "The selected project no longer exists.",
      }),
    );
    return card;
  }

  const portfolio = portfolios.find((p) => p.id === project.portfolioId) ?? null;

  const header = createElement("div", { className: "panel-header" });
  header.appendChild(createElement("h2", { text: project.name }));
  header.appendChild(
    createElement("p", {
      className: "panel-subtitle",
      text: `Type: ${project.type}`,
    }),
  );
  card.appendChild(header);

  if (portfolio) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: `Portfolio: ${portfolio.name} · Client: ${portfolio.client}`,
      }),
    );
  }

  // Project team section
  const teamHeading = createElement("h3", {
    className: "panel-section-title",
    text: "Project team",
  });
  card.appendChild(teamHeading);

  const teamForm = createElement("form", { className: "form project-team-form" }) as HTMLFormElement;

  const employeeGroup = createElement("div", { className: "form-group" });
  const employeeLabel = createElement("label", { text: "Employee name" });
  const employeeInput = createElement("input") as HTMLInputElement;
  employeeInput.type = "text";
  employeeInput.placeholder = "e.g. John Doe";
  employeeInput.required = true;
  employeeGroup.appendChild(employeeLabel);
  employeeGroup.appendChild(employeeInput);

  const roleGroup = createElement("div", { className: "form-group" });
  const roleLabel = createElement("label", { text: "Mercer role" });
  const roleInput = createElement("input") as HTMLInputElement;
  roleInput.type = "text";
  roleInput.placeholder = "e.g. Sr. Developer";
  roleGroup.appendChild(roleLabel);
  roleGroup.appendChild(roleInput);

  const billableGroup = createElement("div", { className: "form-group" });
  const billableLabel = createElement("label", { text: "Billable" });
  const billableSelect = createElement("select") as HTMLSelectElement;
  ["Yes", "No"].forEach((v) => {
    const opt = createElement("option", { text: v }) as HTMLOptionElement;
    opt.value = v;
    billableSelect.appendChild(opt);
  });
  billableGroup.appendChild(billableLabel);
  billableGroup.appendChild(billableSelect);

  const teamAllocGroup = createElement("div", { className: "form-group" });
  const teamAllocLabel = createElement("label", { text: "Team allocation (%)" });
  const teamAllocInput = createElement("input") as HTMLInputElement;
  teamAllocInput.type = "number";
  teamAllocInput.min = "0";
  teamAllocInput.max = "100";
  teamAllocInput.step = "5";
  teamAllocInput.placeholder = "100";
  teamAllocGroup.appendChild(teamAllocLabel);
  teamAllocGroup.appendChild(teamAllocInput);

  const sowAllocGroup = createElement("div", { className: "form-group" });
  const sowAllocLabel = createElement("label", { text: "SOW allocation (%)" });
  const sowAllocInput = createElement("input") as HTMLInputElement;
  sowAllocInput.type = "number";
  sowAllocInput.min = "0";
  sowAllocInput.max = "100";
  sowAllocInput.step = "5";
  sowAllocInput.placeholder = "100";
  sowAllocGroup.appendChild(sowAllocLabel);
  sowAllocGroup.appendChild(sowAllocInput);

  const rateGroup = createElement("div", { className: "form-group" });
  const rateLabel = createElement("label", { text: "Rate" });
  const rateInput = createElement("input") as HTMLInputElement;
  rateInput.type = "number";
  rateInput.min = "0";
  rateInput.step = "1";
  rateInput.placeholder = "70";
  rateGroup.appendChild(rateLabel);
  rateGroup.appendChild(rateInput);

  const hiddenMemberIdInput = createElement("input") as HTMLInputElement;
  hiddenMemberIdInput.type = "hidden";

  const teamActions = createElement("div", { className: "form-actions" });
  const saveMemberBtn = createElement("button", {
    className: "btn primary",
    text: "Save member",
  }) as HTMLButtonElement;
  saveMemberBtn.type = "submit";
  const clearMemberBtn = createElement("button", {
    className: "btn ghost",
    text: "Clear",
  }) as HTMLButtonElement;
  clearMemberBtn.type = "button";
  teamActions.appendChild(saveMemberBtn);
  teamActions.appendChild(clearMemberBtn);

  teamForm.appendChild(employeeGroup);
  teamForm.appendChild(roleGroup);
  teamForm.appendChild(billableGroup);
  teamForm.appendChild(teamAllocGroup);
  teamForm.appendChild(sowAllocGroup);
  teamForm.appendChild(rateGroup);
  teamForm.appendChild(hiddenMemberIdInput);
  teamForm.appendChild(teamActions);

  teamForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const employeeName = employeeInput.value.trim();
    const mercerRole = roleInput.value.trim();
    const billable = billableSelect.value as "Yes" | "No";
    const teamAllocationPct = Number(teamAllocInput.value || "0");
    const sowAllocationPct = Number(sowAllocInput.value || "0");
    const rate = Number(rateInput.value || "0");
    const existingId = hiddenMemberIdInput.value ? Number(hiddenMemberIdInput.value) : null;

    if (!employeeName) {
      alert("Please enter an employee name.");
      return;
    }

    if (existingId != null) {
      projectTeamMembers = projectTeamMembers.map((m) =>
        m.id === existingId
          ? {
              ...m,
              employeeName,
              mercerRole,
              billable,
              teamAllocationPct,
              sowAllocationPct,
              rate,
            }
          : m,
      );
    } else {
      projectTeamMembers.push({
        id: teamMemberIdCounter++,
        projectId: project.id,
        employeeName,
        mercerRole,
        billable,
        teamAllocationPct,
        sowAllocationPct,
        rate,
      });
    }

    employeeInput.value = "";
    roleInput.value = "";
    teamAllocInput.value = "";
    sowAllocInput.value = "";
    rateInput.value = "";
    hiddenMemberIdInput.value = "";

    render();
  });

  clearMemberBtn.addEventListener("click", () => {
    employeeInput.value = "";
    roleInput.value = "";
    teamAllocInput.value = "";
    sowAllocInput.value = "";
    rateInput.value = "";
    hiddenMemberIdInput.value = "";
  });

  card.appendChild(teamForm);

  const projectMembers = projectTeamMembers.filter((m) => m.projectId === project.id);

  if (projectMembers.length === 0) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "No team members yet. Add at least one using the form above.",
      }),
    );
    return card;
  }

  const tableWrapper = createElement("div", { className: "table-wrapper" });
  const tableScroll = createElement("div", { className: "table-scroll" });
  const table = document.createElement("table");

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  [
    "Employee name",
    "Mercer role",
    "Billable",
    "Team allocation",
    "SOW allocation",
    "Rate",
    "Cost",
    "",
  ].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    if (label === "Rate" || label === "Cost") {
      th.classList.add("cell-right");
    }
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  projectMembers.forEach((member) => {
    const row = document.createElement("tr");

    const cost =
      (member.rate * (member.sowAllocationPct || 0)) / 100 || 0;

    const cells: (string | number)[] = [
      member.employeeName,
      member.mercerRole || "—",
      member.billable,
      `${member.teamAllocationPct || 0}%`,
      `${member.sowAllocationPct || 0}%`,
      member.rate.toFixed(2),
      cost.toFixed(2),
    ];

    cells.forEach((value, index) => {
      const td = document.createElement("td");
      td.textContent = String(value);
      if (index >= 5) {
        td.classList.add("cell-right");
      }
      row.appendChild(td);
    });

    const actionsTd = document.createElement("td");
    actionsTd.className = "cell-actions";

    const editBtn = createElement("button", {
      className: "btn-link",
      text: "Edit",
    }) as HTMLButtonElement;
    editBtn.addEventListener("click", () => {
      hiddenMemberIdInput.value = String(member.id);
      employeeInput.value = member.employeeName;
      roleInput.value = member.mercerRole;
      billableSelect.value = member.billable;
      teamAllocInput.value = String(member.teamAllocationPct);
      sowAllocInput.value = String(member.sowAllocationPct);
      rateInput.value = String(member.rate);
      employeeInput.focus();
    });

    const deleteBtn = createElement("button", {
      className: "btn-link btn-link-danger",
      text: "Remove",
    }) as HTMLButtonElement;
    deleteBtn.addEventListener("click", () => {
      if (!confirm("Are you sure you want to remove this team member from the project?")) {
        return;
      }
      projectTeamMembers = projectTeamMembers.filter((m) => m.id !== member.id);
      render();
    });

    actionsTd.appendChild(editBtn);
    actionsTd.appendChild(deleteBtn);
    row.appendChild(actionsTd);

    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  tableScroll.appendChild(table);
  tableWrapper.appendChild(tableScroll);
  card.appendChild(tableWrapper);

  return card;
}

function renderPortfoliosSection(): HTMLElement {
  const section = createElement("section");

  const header = createElement("div", { className: "panel-header" });
  header.appendChild(createElement("h2", { text: "Portfolios" }));
  section.appendChild(header);

  // Create / edit form
  const form = createElement("form", { className: "form" }) as HTMLFormElement;

  const nameGroup = createElement("div", { className: "form-group" });
  const nameLabel = createElement("label", { text: "Portfolio name" });
  const nameInput = createElement("input") as HTMLInputElement;
  nameInput.type = "text";
  nameInput.required = true;
  nameInput.placeholder = "e.g. LATAM Portfolio";
  nameGroup.appendChild(nameLabel);
  nameGroup.appendChild(nameInput);

  const clientGroup = createElement("div", { className: "form-group" });
  const clientLabel = createElement("label", { text: "Client" });
  const clientInput = createElement("input") as HTMLInputElement;
  clientInput.type = "text";
  clientInput.required = true;
  clientInput.placeholder = "e.g. Acme Corp";
  clientGroup.appendChild(clientLabel);
  clientGroup.appendChild(clientInput);

  const hiddenIdInput = createElement("input") as HTMLInputElement;
  hiddenIdInput.type = "hidden";

  const submitBtn = createElement("button", {
    className: "btn primary",
    text: "Save portfolio",
  }) as HTMLButtonElement;
  submitBtn.type = "submit";

  const resetBtn = createElement("button", {
    className: "btn ghost",
    text: "Clear",
  }) as HTMLButtonElement;
  resetBtn.type = "button";

  const actions = createElement("div", { className: "form-actions" });
  actions.appendChild(submitBtn);
  actions.appendChild(resetBtn);

  form.appendChild(nameGroup);
  form.appendChild(clientGroup);
  form.appendChild(hiddenIdInput);
  form.appendChild(actions);

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = nameInput.value.trim();
    const client = clientInput.value.trim();
    const existingId = hiddenIdInput.value ? Number(hiddenIdInput.value) : null;

    if (!name || !client) {
      alert("Please enter portfolio name and client.");
      return;
    }

    if (existingId != null) {
      portfolios = portfolios.map((p) =>
        p.id === existingId ? { ...p, name, client } : p,
      );
    } else {
      const newPortfolio: Portfolio = {
        id: portfolioIdCounter++,
        name,
        client,
      };
      portfolios.push(newPortfolio);
      if (selectedPortfolioId == null) {
        selectedPortfolioId = newPortfolio.id;
      }
    }

    nameInput.value = "";
    clientInput.value = "";
    hiddenIdInput.value = "";

    render();
  });

  resetBtn.addEventListener("click", () => {
    nameInput.value = "";
    clientInput.value = "";
    hiddenIdInput.value = "";
  });

  section.appendChild(form);

  // Portfolio list
  const list = createElement("div", { className: "list" });

  if (portfolios.length === 0) {
    list.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "No portfolios yet. Create the first one using the form above.",
      }),
    );
  } else {
    portfolios.forEach((portfolio) => {
      const item = createElement("div", {
        className:
          "list-item" + (portfolio.id === selectedPortfolioId ? " selected" : ""),
      });

      const main = createElement("div", { className: "list-item-main" });
      const title = createElement("div", { className: "list-item-title", text: portfolio.name });
      const subtitle = createElement("div", {
        className: "list-item-subtitle",
        text: `Client: ${portfolio.client}`,
      });
      main.appendChild(title);
      main.appendChild(subtitle);

      const itemActions = createElement("div", { className: "list-item-actions" });

      const viewProjectsBtn = createElement("button", {
        className: "btn ghost small",
        text: "View projects",
      }) as HTMLButtonElement;
      viewProjectsBtn.type = "button";
      viewProjectsBtn.addEventListener("click", () => {
        selectedPortfolioId = portfolio.id;
        activeSection = "admin-projects";
        render();
      });

      const viewDetailsBtn = createElement("button", {
        className: "btn ghost small",
        text: "Details",
      }) as HTMLButtonElement;
      viewDetailsBtn.type = "button";
      viewDetailsBtn.addEventListener("click", () => {
        selectedPortfolioId = portfolio.id;
        activeSection = "portfolio-details";
        render();
      });

      const editBtn = createElement("button", {
        className: "btn ghost small",
        text: "Edit",
      }) as HTMLButtonElement;
      editBtn.type = "button";
      editBtn.addEventListener("click", () => {
        hiddenIdInput.value = String(portfolio.id);
        nameInput.value = portfolio.name;
        clientInput.value = portfolio.client;
        nameInput.focus();
      });

      const deleteBtn = createElement("button", {
        className: "btn danger small",
        text: "Delete",
      }) as HTMLButtonElement;
      deleteBtn.type = "button";
      deleteBtn.addEventListener("click", () => {
        const relatedProjects = projects.filter(
          (project) => project.portfolioId === portfolio.id,
        );
        if (
          relatedProjects.length > 0 &&
          !confirm(
            `This portfolio has ${relatedProjects.length} project(s) linked. ` +
              "Deleting it will also remove those projects. Continue?",
          )
        ) {
          return;
        }

        portfolios = portfolios.filter((p) => p.id !== portfolio.id);
        projects = projects.filter((project) => project.portfolioId !== portfolio.id);

        if (selectedPortfolioId === portfolio.id) {
          selectedPortfolioId = portfolios.length > 0 ? portfolios[0].id : null;
        }

        render();
      });

      itemActions.appendChild(viewProjectsBtn);
      itemActions.appendChild(viewDetailsBtn);
      itemActions.appendChild(editBtn);
      itemActions.appendChild(deleteBtn);

      item.appendChild(main);
      item.appendChild(itemActions);

      list.appendChild(item);
    });
  }

  section.appendChild(list);

  return section;
}

function renderProjectsSection(): HTMLElement {
  const section = createElement("section");

  const header = createElement("div", { className: "panel-header" });
  header.appendChild(createElement("h2", { text: "Projects" }));

  const portfolioSelectWrap = createElement("div", { className: "form-group" });
  const portfolioLabel = createElement("label", { text: "Portfolio" });
  const portfolioSelect = createElement("select") as HTMLSelectElement;
  portfolioSelect.className = "portfolio-select";
  const emptyOpt = createElement("option", { text: "Select a portfolio" }) as HTMLOptionElement;
  emptyOpt.value = "";
  portfolioSelect.appendChild(emptyOpt);
  portfolios.forEach((p) => {
    const opt = createElement("option", { text: `${p.name} - ${p.client}` }) as HTMLOptionElement;
    opt.value = String(p.id);
    portfolioSelect.appendChild(opt);
  });
  portfolioSelect.value = selectedPortfolioId != null ? String(selectedPortfolioId) : "";
  portfolioSelect.addEventListener("change", () => {
    const v = portfolioSelect.value;
    selectedPortfolioId = v ? Number(v) : null;
    render();
  });
  portfolioSelectWrap.appendChild(portfolioLabel);
  portfolioSelectWrap.appendChild(portfolioSelect);
  section.appendChild(header);
  section.appendChild(portfolioSelectWrap);

  if (selectedPortfolioId == null) {
    section.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "Select a portfolio above to view and create projects.",
      }),
    );
    return section;
  }

  // Create / edit project form
  const form = createElement("form", { className: "form" }) as HTMLFormElement;

  const nameGroup = createElement("div", { className: "form-group" });
  const nameLabel = createElement("label", { text: "Project name" });
  const nameInput = createElement("input") as HTMLInputElement;
  nameInput.type = "text";
  nameInput.required = true;
  nameInput.placeholder = "e.g. CRM Implementation";
  nameGroup.appendChild(nameLabel);
  nameGroup.appendChild(nameInput);

  const typeGroup = createElement("div", { className: "form-group" });
  const typeLabel = createElement("label", { text: "Project type" });
  const typeSelect = createElement("select") as HTMLSelectElement;
  const types: ProjectType[] = [
    "Staff Augmentation",
    "Time & Materials",
    "Fixed Time and Fixed Price",
  ];
  const emptyOption = createElement("option", { text: "Select a type" }) as HTMLOptionElement;
  emptyOption.value = "";
  typeSelect.appendChild(emptyOption);
  types.forEach((t) => {
    const option = createElement("option", { text: t }) as HTMLOptionElement;
    option.value = t;
    typeSelect.appendChild(option);
  });
  typeGroup.appendChild(typeLabel);
  typeGroup.appendChild(typeSelect);

  const hiddenIdInput = createElement("input") as HTMLInputElement;
  hiddenIdInput.type = "hidden";

  const submitBtn = createElement("button", {
    className: "btn primary",
    text: "Save project",
  }) as HTMLButtonElement;
  submitBtn.type = "submit";

  const resetBtn = createElement("button", {
    className: "btn ghost",
    text: "Clear",
  }) as HTMLButtonElement;
  resetBtn.type = "button";

  const actions = createElement("div", { className: "form-actions" });
  actions.appendChild(submitBtn);
  actions.appendChild(resetBtn);

  form.appendChild(nameGroup);
  form.appendChild(typeGroup);
  form.appendChild(hiddenIdInput);
  form.appendChild(actions);

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = nameInput.value.trim();
    const type = typeSelect.value as ProjectType | "";
    const existingId = hiddenIdInput.value ? Number(hiddenIdInput.value) : null;

    if (!name || !type) {
      alert("Please enter project name and type.");
      return;
    }

    if (existingId != null) {
      projects = projects.map((project) =>
        project.id === existingId ? { ...project, name, type } : project,
      );
    } else {
      projects.push({
        id: projectIdCounter++,
        name,
        type,
        portfolioId: selectedPortfolioId!,
      });
    }

    nameInput.value = "";
    typeSelect.value = "";
    hiddenIdInput.value = "";

    render();
  });

  resetBtn.addEventListener("click", () => {
    nameInput.value = "";
    typeSelect.value = "";
    hiddenIdInput.value = "";
  });

  section.appendChild(form);

  // Projects list for selected portfolio
  const list = createElement("div", { className: "list" });
  const currentProjects = projects.filter(
    (project) => project.portfolioId === selectedPortfolioId,
  );

  if (currentProjects.length === 0) {
    list.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "This portfolio has no projects yet. Create the first one using the form above.",
      }),
    );
  } else {
    currentProjects.forEach((project) => {
      const item = createElement("div", {
        className:
          "list-item" + (project.id === selectedProjectId ? " selected" : ""),
      });

      const main = createElement("div", { className: "list-item-main" });
      const title = createElement("div", {
        className: "list-item-title",
        text: project.name,
      });
      const subtitle = createElement("div", {
        className: "list-item-subtitle",
        text: `Type: ${project.type}`,
      });
      main.appendChild(title);
      main.appendChild(subtitle);

      const itemActions = createElement("div", { className: "list-item-actions" });

      const detailsBtn = createElement("button", {
        className: "btn ghost small",
        text: "Details",
      }) as HTMLButtonElement;
      detailsBtn.type = "button";
      detailsBtn.addEventListener("click", () => {
        selectedProjectId = project.id;
        activeSection = "project-details";
        render();
      });

      const editBtn = createElement("button", {
        className: "btn ghost small",
        text: "Edit",
      }) as HTMLButtonElement;
      editBtn.type = "button";
      editBtn.addEventListener("click", () => {
        hiddenIdInput.value = String(project.id);
        nameInput.value = project.name;
        typeSelect.value = project.type;
        nameInput.focus();
      });

      const deleteBtn = createElement("button", {
        className: "btn danger small",
        text: "Delete",
      }) as HTMLButtonElement;
      deleteBtn.type = "button";
      deleteBtn.addEventListener("click", () => {
        if (!confirm("Are you sure you want to delete this project?")) {
          return;
        }
        projects = projects.filter((p) => p.id !== project.id);
        render();
      });

      itemActions.appendChild(detailsBtn);
      itemActions.appendChild(editBtn);
      itemActions.appendChild(deleteBtn);

      item.appendChild(main);
      item.appendChild(itemActions);

      list.appendChild(item);
    });
  }

  section.appendChild(list);

  return section;
}

render();
