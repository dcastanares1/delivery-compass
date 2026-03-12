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

interface Resource {
  id: number;
  name: string;
  mercerRole: string;
  defaultRate: number;
  haloEmail: string | null;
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

type SectionKey =
  | "overview"
  | "admin-portfolios"
  | "admin-projects"
  | "admin-resources"
  | "portfolio-details"
  | "project-details";

let portfolios: Portfolio[] = [];
let projects: Project[] = [];
let resources: Resource[] = [];
let selectedPortfolioId: number | null = null;
let selectedProjectId: number | null = null;
let activeSection: SectionKey = "admin-portfolios";
let settingsExpanded = true;
let expandedPortfolioIds = new Set<number>();

let portfolioIdCounter = 1;
let projectIdCounter = 1;
let teamMemberIdCounter = 1;
let resourceIdCounter = 1;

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
  if (supabase && portfolios.length === 0 && projects.length === 0) {
    void hydrateFromSupabase();
  }
}

async function hydrateFromSupabase() {
  if (!supabase) return;
  const [{ data: portfoliosData }, { data: projectsData }, { data: teamData }, { data: resourcesData }] =
    await Promise.all([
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
      supabase
        .from("resources")
        .select("id, name, mercer_role, default_rate, halo_email")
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

  resources =
    resourcesData?.map((row) => ({
      id: row.id,
      name: row.name,
      mercerRole: row.mercer_role,
      defaultRate: row.default_rate,
      haloEmail: row.halo_email ?? null,
    })) ?? [];

  portfolioIdCounter = portfolios.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  projectIdCounter = projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  teamMemberIdCounter = projectTeamMembers.reduce((max, m) => Math.max(max, m.id), 0) + 1;
  resourceIdCounter = resources.reduce((max, r) => Math.max(max, r.id), 0) + 1;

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

  function addSidebarIcon(
    button: HTMLButtonElement,
    kind: "dashboard" | "portfolios" | "projects" | "resources",
  ) {
    const iconSpan = document.createElement("span");
    iconSpan.className = "sidebar-nav-icon";

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("aria-hidden", "true");

    if (kind === "dashboard") {
      const rect1 = document.createElementNS(svgNS, "rect");
      rect1.setAttribute("x", "2.5");
      rect1.setAttribute("y", "3");
      rect1.setAttribute("width", "7");
      rect1.setAttribute("height", "6");
      const rect2 = document.createElementNS(svgNS, "rect");
      rect2.setAttribute("x", "10.5");
      rect2.setAttribute("y", "3");
      rect2.setAttribute("width", "7");
      rect2.setAttribute("height", "4");
      const rect3 = document.createElementNS(svgNS, "rect");
      rect3.setAttribute("x", "2.5");
      rect3.setAttribute("y", "10.5");
      rect3.setAttribute("width", "7");
      rect3.setAttribute("height", "6");
      const rect4 = document.createElementNS(svgNS, "rect");
      rect4.setAttribute("x", "10.5");
      rect4.setAttribute("y", "8.5");
      rect4.setAttribute("width", "7");
      rect4.setAttribute("height", "8");
      [rect1, rect2, rect3, rect4].forEach((r) => {
        r.setAttribute("rx", "1.4");
        svg.appendChild(r);
      });
    } else if (kind === "portfolios") {
      const folder = document.createElementNS(svgNS, "path");
      folder.setAttribute(
        "d",
        "M3 6.5h4l1.4-2h8.1a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 16.5 16H3.5A1.5 1.5 0 0 1 2 14.5V8a1.5 1.5 0 0 1 1-1.5Z",
      );
      svg.appendChild(folder);
    } else if (kind === "projects") {
      const line1 = document.createElementNS(svgNS, "rect");
      line1.setAttribute("x", "3");
      line1.setAttribute("y", "4");
      line1.setAttribute("width", "14");
      line1.setAttribute("height", "2");
      const line2 = document.createElementNS(svgNS, "rect");
      line2.setAttribute("x", "3");
      line2.setAttribute("y", "9");
      line2.setAttribute("width", "10");
      line2.setAttribute("height", "2");
      const line3 = document.createElementNS(svgNS, "rect");
      line3.setAttribute("x", "3");
      line3.setAttribute("y", "14");
      line3.setAttribute("width", "7");
      line3.setAttribute("height", "2");
      [line1, line2, line3].forEach((r) => {
        r.setAttribute("rx", "1");
        svg.appendChild(r);
      });
    } else if (kind === "resources") {
      const outer = document.createElementNS(svgNS, "circle");
      outer.setAttribute("cx", "10");
      outer.setAttribute("cy", "7");
      outer.setAttribute("r", "3");
      const base = document.createElementNS(svgNS, "path");
      base.setAttribute("d", "M4.5 15.5a5.5 5.5 0 0 1 11 0");
      svg.appendChild(outer);
      svg.appendChild(base);
    }

    iconSpan.appendChild(svg);

    const labelSpan = document.createElement("span");
    labelSpan.className = "sidebar-nav-label-text";
    labelSpan.textContent = button.textContent ?? "";
    button.textContent = "";
    button.appendChild(iconSpan);
    button.appendChild(labelSpan);
  }

  const overviewBtn = createElement("button", {
    className:
      "sidebar-nav-item" + (activeSection === "overview" ? " sidebar-nav-item-active" : ""),
    text: "Dashboard",
  }) as HTMLButtonElement;
  overviewBtn.type = "button";
  overviewBtn.addEventListener("click", () => {
    activeSection = "overview";
    selectedPortfolioId = portfolios[0]?.id ?? null;
    selectedProjectId = null;
    render();
  });
  addSidebarIcon(overviewBtn, "dashboard");
  nav.appendChild(overviewBtn);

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
    const chevron = document.createElement("span");
    chevron.className = "sidebar-tree-chevron";
    chevron.textContent = expandedPortfolioIds.has(portfolio.id) ? "▾" : "▸";
    const label = document.createElement("span");
    label.className = "sidebar-nav-label-text";
    label.textContent = `${portfolio.name} - ${portfolio.client}`;
    portfolioBtn.textContent = "";
    portfolioBtn.appendChild(label);
    portfolioBtn.appendChild(chevron);

    portfolioBtn.addEventListener("click", () => {
      if (expandedPortfolioIds.has(portfolio.id)) {
        expandedPortfolioIds.delete(portfolio.id);
      } else {
        expandedPortfolioIds.add(portfolio.id);
      }
      selectedPortfolioId = portfolio.id;
      selectedProjectId = null;
      activeSection = "portfolio-details";
      render();
    });
    nav.appendChild(portfolioBtn);

    if (expandedPortfolioIds.has(portfolio.id)) {
      const relatedProjects = projects.filter((p) => p.portfolioId === portfolio.id);
      relatedProjects.forEach((project, index) => {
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
        if (index === relatedProjects.length - 1) {
          projectBtn.classList.add("sidebar-nav-item-project-last");
        }
        nav.appendChild(projectBtn);
      });
    }
  });

  // Settings section (formerly Admin) – placed at the end
  const settingsToggle = createElement("button", {
    className: "sidebar-nav-label sidebar-nav-label-button",
    text: "Settings",
  }) as HTMLButtonElement;
  settingsToggle.type = "button";
  settingsToggle.addEventListener("click", () => {
    settingsExpanded = !settingsExpanded;
    render();
  });
  nav.appendChild(settingsToggle);

  if (settingsExpanded) {
    const portfoliosAdminBtn = createElement("button", {
      className:
        "sidebar-nav-item" +
        (activeSection === "admin-portfolios" ? " sidebar-nav-item-active" : ""),
      text: "Portfolios",
    }) as HTMLButtonElement;
    portfoliosAdminBtn.type = "button";
    portfoliosAdminBtn.addEventListener("click", () => {
      activeSection = "admin-portfolios";
      render();
    });
    addSidebarIcon(portfoliosAdminBtn, "portfolios");
    nav.appendChild(portfoliosAdminBtn);

    const projectsAdminBtn = createElement("button", {
      className:
        "sidebar-nav-item" +
        (activeSection === "admin-projects" ? " sidebar-nav-item-active" : ""),
      text: "Projects",
    }) as HTMLButtonElement;
    projectsAdminBtn.type = "button";
    projectsAdminBtn.addEventListener("click", () => {
      activeSection = "admin-projects";
      render();
    });
    addSidebarIcon(projectsAdminBtn, "projects");
    nav.appendChild(projectsAdminBtn);

    const resourcesAdminBtn = createElement("button", {
      className:
        "sidebar-nav-item" +
        (activeSection === "admin-resources" ? " sidebar-nav-item-active" : ""),
      text: "Resources",
    }) as HTMLButtonElement;
    resourcesAdminBtn.type = "button";
    resourcesAdminBtn.addEventListener("click", () => {
      activeSection = "admin-resources";
      render();
    });
    addSidebarIcon(resourcesAdminBtn, "resources");
    nav.appendChild(resourcesAdminBtn);
  }

  sidebar.appendChild(logo);
  sidebar.appendChild(nav);

  const footer = createElement("div", { className: "sidebar-footer", text: "v0.1 · Draft" });
  sidebar.appendChild(footer);

  return sidebar;
}

function renderMainArea(): HTMLElement {
  const main = createElement("div", { className: "main-area" });

  const header = createElement("header", { className: "main-header" });
  let titleText = "";
  let subtitleText = "";

  if (activeSection === "overview") {
    titleText = "Dashboard";
    subtitleText = "Coming soon: delivery health and status metrics.";
  } else if (
    activeSection === "admin-portfolios" ||
    activeSection === "admin-projects" ||
    activeSection === "admin-resources"
  ) {
    const breadcrumbs = createElement("nav", { className: "breadcrumbs" });
    const adminLink = createElement("button", {
      className:
        "breadcrumbs-item" + (activeSection === "admin-portfolios" ? " breadcrumbs-item-active" : ""),
      text: "Admin",
    }) as HTMLButtonElement;
    adminLink.type = "button";
    adminLink.addEventListener("click", () => {
      activeSection = "admin-portfolios";
      render();
    });

    const separator = createElement("span", {
      className: "breadcrumbs-separator",
      text: "›",
    });

    const currentLabel =
      activeSection === "admin-portfolios"
        ? "Portfolios"
        : activeSection === "admin-projects"
          ? "Projects"
          : "Resources";
    const current = createElement("span", {
      className: "breadcrumbs-item breadcrumbs-item-current",
      text: currentLabel,
    });

    breadcrumbs.appendChild(adminLink);
    breadcrumbs.appendChild(separator);
    breadcrumbs.appendChild(current);
    header.appendChild(breadcrumbs);

    titleText = currentLabel;
    subtitleText =
      activeSection === "admin-portfolios"
        ? "Create and manage portfolios."
        : activeSection === "admin-projects"
          ? "Create and manage projects for a selected portfolio."
          : "Create and manage reusable resources for your projects.";
  } else if (activeSection === "portfolio-details") {
    titleText = "Portfolio details";
    subtitleText = "Quick view of the selected portfolio and its projects.";
  } else if (activeSection === "project-details") {
    titleText = "Project details";
    subtitleText = "Quick view of the selected project in its portfolio.";
  }
  // Only show main title/subtitle in header for non-admin sections
  if (
    activeSection === "overview" ||
    activeSection === "portfolio-details" ||
    activeSection === "project-details"
  ) {
    const title = createElement("h1", { text: titleText });
    const subtitle = createElement("p", { className: "main-header-subtitle", text: subtitleText });
    header.appendChild(title);
    header.appendChild(subtitle);
  }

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

  if (activeSection === "admin-resources") {
    const panel = createElement("div", { className: "panel panel-full" });
    panel.appendChild(renderResourcesSection());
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

  // Project team section (list + modal trigger)
  const teamHeaderRow = createElement("div", { className: "panel-section-header" });
  const teamHeading = createElement("h3", {
    className: "panel-section-title",
    text: "Project team",
  });
  const addMemberBtn = createElement("button", {
    className: "btn primary small",
    text: "Add team member",
  }) as HTMLButtonElement;
  addMemberBtn.type = "button";
  teamHeaderRow.appendChild(teamHeading);
  teamHeaderRow.appendChild(addMemberBtn);
  card.appendChild(teamHeaderRow);

  function openTeamMemberModal(existingMember?: ProjectTeamMember) {
    const overlay = createElement("div", { className: "modal-overlay" });
    const modal = createElement("div", { className: "modal" });

    const modalHeader = createElement("div", { className: "modal-header" });
    const modalTitle = createElement("h3", {
      className: "modal-title",
      text: existingMember ? "Edit team member" : "Add team member",
    });
    const closeBtn = createElement("button", {
      className: "modal-close",
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";

    const modalBody = createElement("div", { className: "modal-body" });

    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);
    modal.appendChild(modalBody);
    overlay.appendChild(modal);

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });

    // Build form inside modal
    const teamForm = createElement("form", {
      className: "form project-team-form",
    }) as HTMLFormElement;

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

    const teamActions = createElement("div", { className: "form-actions" });
    const saveMemberBtn = createElement("button", {
      className: "btn primary",
      text: existingMember ? "Save changes" : "Save member",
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
    teamForm.appendChild(teamActions);

    const suggestionsInfo =
      resources.length === 0
        ? createElement("p", {
            className: "empty-state",
            text: "No predefined resources yet. You can create them in Admin · Resources.",
          })
        : null;

    const suggestionsContainer = createElement("div", {
      className: "typeahead-container",
    });
    const suggestionsList = createElement("div", {
      className: "typeahead-list",
    });
    suggestionsContainer.appendChild(suggestionsList);

    // Prefill if editing
    if (existingMember) {
      employeeInput.value = existingMember.employeeName;
      roleInput.value = existingMember.mercerRole;
      billableSelect.value = existingMember.billable;
      teamAllocInput.value = String(existingMember.teamAllocationPct ?? "");
      sowAllocInput.value = String(existingMember.sowAllocationPct ?? "");
      rateInput.value = String(existingMember.rate ?? "");
    } else {
      if (resources.length > 0) {
        billableSelect.value = resources[0].billable;
      }
    }

    function clearSuggestions() {
      suggestionsList.innerHTML = "";
      suggestionsList.classList.remove("visible");
    }

    function showSuggestions(query: string) {
      suggestionsList.innerHTML = "";
      const trimmed = query.trim().toLowerCase();
      if (!trimmed) {
        clearSuggestions();
        return;
      }
      const matches = resources.filter((r) =>
        r.name.toLowerCase().includes(trimmed),
      );
      if (matches.length === 0) {
        clearSuggestions();
        return;
      }

      matches.slice(0, 8).forEach((resource) => {
        const item = createElement("button", {
          className: "typeahead-item",
          text: `${resource.name} · ${resource.mercerRole || "No role"}`,
        }) as HTMLButtonElement;
        item.type = "button";
        item.addEventListener("click", () => {
          employeeInput.value = resource.name;
          roleInput.value = resource.mercerRole;
          rateInput.value = String(resource.defaultRate ?? "");
          clearSuggestions();
          employeeInput.focus();
        });
        suggestionsList.appendChild(item);
      });

      suggestionsList.classList.add("visible");
    }

    employeeInput.addEventListener("input", () => {
      showSuggestions(employeeInput.value);
    });

    employeeInput.addEventListener("blur", () => {
      setTimeout(() => {
        clearSuggestions();
      }, 150);
    });

    teamForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const employeeName = employeeInput.value.trim();
      const mercerRole = roleInput.value.trim();
      const billable = billableSelect.value as "Yes" | "No";
      const teamAllocationPct = Number(teamAllocInput.value || "0");
      const sowAllocationPct = Number(sowAllocInput.value || "0");
      const rate = Number(rateInput.value || "0");
      const existingId = existingMember?.id ?? null;

      if (!employeeName) {
        alert("Please enter an employee name.");
        return;
      }

      if (existingId != null) {
        if (!supabase) {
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
          const { error } = await supabase
            .from("project_team_members")
            .update({
              employee_name: employeeName,
              mercer_role: mercerRole,
              billable,
              team_allocation_pct: teamAllocationPct,
              sow_allocation_pct: sowAllocationPct,
              rate,
            })
            .eq("id", existingId);
          if (error) {
            alert(`Error updating team member: ${error.message}`);
            return;
          }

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
        }
      } else {
        if (!supabase) {
          const newMember: ProjectTeamMember = {
            id: teamMemberIdCounter++,
            projectId: project.id,
            employeeName,
            mercerRole,
            billable,
            teamAllocationPct,
            sowAllocationPct,
            rate,
          };
          projectTeamMembers.push(newMember);
        } else {
          const { data, error } = await supabase
            .from("project_team_members")
            .insert({
              project_id: project.id,
              employee_name: employeeName,
              mercer_role: mercerRole,
              billable,
              team_allocation_pct: teamAllocationPct,
              sow_allocation_pct: sowAllocationPct,
              rate,
            })
            .select(
              "id, project_id, employee_name, mercer_role, billable, team_allocation_pct, sow_allocation_pct, rate",
            )
            .single();
          if (error || !data) {
            alert(`Error creating team member: ${error?.message ?? "Unknown error"}`);
            return;
          }
          projectTeamMembers.push({
            id: data.id,
            projectId: data.project_id,
            employeeName: data.employee_name,
            mercerRole: data.mercer_role,
            billable: data.billable as "Yes" | "No",
            teamAllocationPct: data.team_allocation_pct,
            sowAllocationPct: data.sow_allocation_pct,
            rate: data.rate,
          });
        }
      }

      closeModal();
      render();
    });

    clearMemberBtn.addEventListener("click", () => {
      employeeInput.value = "";
      roleInput.value = "";
      billableSelect.value = "Yes";
      teamAllocInput.value = "";
      sowAllocInput.value = "";
      rateInput.value = "";
      employeeInput.focus();
    });

    modalBody.appendChild(teamForm);
    if (suggestionsInfo) {
      modalBody.appendChild(suggestionsInfo);
    }
    modalBody.appendChild(suggestionsContainer);
    document.body.appendChild(overlay);
    employeeInput.focus();
  }

  addMemberBtn.addEventListener("click", () => {
    openTeamMemberModal();
  });

  const projectMembers = projectTeamMembers.filter((m) => m.projectId === project.id);

  if (projectMembers.length === 0) {
    card.appendChild(
      createElement("p", {
        className: "empty-state",
        text: "No team members yet. Add at least one using the “Add team member” button.",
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
    deleteBtn.addEventListener("click", async () => {
      if (!confirm("Are you sure you want to remove this team member from the project?")) {
        return;
      }
      if (supabase) {
        const { error } = await supabase
          .from("project_team_members")
          .delete()
          .eq("id", member.id);
        if (error) {
          alert(`Error deleting team member: ${error.message}`);
          return;
        }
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

function renderResourcesSection(): HTMLElement {
  const section = createElement("section");

  const headerRow = createElement("div", { className: "panel-header panel-header-with-actions" });
  const headerText = createElement("div");
  const title = createElement("h2", { text: "Resources" });
  const subtitle = createElement("p", {
    className: "panel-subtitle",
    text: "Create and manage reusable resources for your projects.",
  });
  headerText.appendChild(title);
  headerText.appendChild(subtitle);
  const addBtn = createElement("button", {
    className: "btn primary small",
    text: "Add resource",
  }) as HTMLButtonElement;
  addBtn.type = "button";
  headerRow.appendChild(headerText);
  headerRow.appendChild(addBtn);
  section.appendChild(headerRow);

  function openResourceModal(existing?: Resource) {
    const overlay = createElement("div", { className: "modal-overlay" });
    const modal = createElement("div", { className: "modal" });

    const modalHeader = createElement("div", { className: "modal-header" });
    const modalTitle = createElement("h3", {
      className: "modal-title",
      text: existing ? "Edit resource" : "Add resource",
    });
    const closeBtn = createElement("button", {
      className: "modal-close",
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";

    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);

    const modalBody = createElement("div", { className: "modal-body" });

    const form = createElement("form", { className: "form" }) as HTMLFormElement;

    const nameGroup = createElement("div", { className: "form-group" });
    const nameLabel = createElement("label", { text: "Resource name" });
    const nameInput = createElement("input") as HTMLInputElement;
    nameInput.type = "text";
    nameInput.required = true;
    nameInput.placeholder = "e.g. John Doe";
    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);

    const roleGroup = createElement("div", { className: "form-group" });
    const roleLabel = createElement("label", { text: "Mercer role" });
    const roleInput = createElement("input") as HTMLInputElement;
    roleInput.type = "text";
    roleInput.placeholder = "e.g. Sr. Developer";
    roleGroup.appendChild(roleLabel);
    roleGroup.appendChild(roleInput);

    const emailGroup = createElement("div", { className: "form-group" });
    const emailLabel = createElement("label", { text: "Halo email" });
    const emailInput = createElement("input") as HTMLInputElement;
    emailInput.type = "email";
    emailInput.placeholder = "e.g. name@halopowered.com";
    emailGroup.appendChild(emailLabel);
    emailGroup.appendChild(emailInput);

    const rateGroup = createElement("div", { className: "form-group" });
    const rateLabel = createElement("label", { text: "Default rate" });
    const rateInput = createElement("input") as HTMLInputElement;
    rateInput.type = "number";
    rateInput.min = "0";
    rateInput.step = "1";
    rateInput.placeholder = "70";
    rateGroup.appendChild(rateLabel);
    rateGroup.appendChild(rateInput);

    const actions = createElement("div", { className: "form-actions" });
    const submitBtn = createElement("button", {
      className: "btn primary",
      text: existing ? "Save changes" : "Save resource",
    }) as HTMLButtonElement;
    submitBtn.type = "submit";
    const resetBtn = createElement("button", {
      className: "btn ghost",
      text: "Clear",
    }) as HTMLButtonElement;
    resetBtn.type = "button";

    actions.appendChild(submitBtn);
    actions.appendChild(resetBtn);

    form.appendChild(nameGroup);
    form.appendChild(roleGroup);
    form.appendChild(emailGroup);
    form.appendChild(rateGroup);
    form.appendChild(actions);

    if (existing) {
      nameInput.value = existing.name;
      roleInput.value = existing.mercerRole;
      emailInput.value = existing.haloEmail ?? "";
      rateInput.value = String(existing.defaultRate ?? "");
    }

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });

    resetBtn.addEventListener("click", () => {
      nameInput.value = "";
      roleInput.value = "";
      emailInput.value = "";
      rateInput.value = "";
      nameInput.focus();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = nameInput.value.trim();
      const mercerRole = roleInput.value.trim();
      const haloEmail = emailInput.value.trim() || null;
      const defaultRate = Number(rateInput.value || "0");

      if (!name) {
        alert("Please enter a resource name.");
        return;
      }

      if (existing) {
        if (!supabase) {
          resources = resources.map((r) =>
            r.id === existing.id ? { ...r, name, mercerRole, defaultRate, haloEmail } : r,
          );
        } else {
          const { error } = await supabase
            .from("resources")
            .update({
              name,
              mercer_role: mercerRole,
              default_rate: defaultRate,
              halo_email: haloEmail,
            })
            .eq("id", existing.id);
          if (error) {
            alert(`Error updating resource: ${error.message}`);
            return;
          }

          resources = resources.map((r) =>
            r.id === existing.id ? { ...r, name, mercerRole, defaultRate, haloEmail } : r,
          );
        }
      } else {
        if (!supabase) {
          resources.push({
            id: resourceIdCounter++,
            name,
            mercerRole,
            defaultRate,
            haloEmail,
          });
        } else {
          const { data, error } = await supabase
            .from("resources")
            .insert({
              name,
              mercer_role: mercerRole,
              default_rate: defaultRate,
              halo_email: haloEmail,
            })
            .select("id, name, mercer_role, default_rate, halo_email")
            .single();
          if (error || !data) {
            alert(`Error creating resource: ${error?.message ?? "Unknown error"}`);
            return;
          }
          resources.push({
            id: data.id,
            name: data.name,
            mercerRole: data.mercer_role,
            defaultRate: data.default_rate,
            haloEmail: data.halo_email ?? null,
          });
        }
      }

      closeModal();
      render();
    });

    modalBody.appendChild(form);
    modal.appendChild(modalBody);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    nameInput.focus();
  }

  addBtn.addEventListener("click", () => {
    openResourceModal();
  });

  let currentPage = 1;
  const pageSize = 20;

  function openDeleteResourceModal(resource: Resource) {
    const overlay = createElement("div", { className: "modal-overlay" });
    const modal = createElement("div", { className: "modal modal-danger" });

    const header = createElement("div", { className: "modal-header" });
    const title = createElement("h3", {
      className: "modal-title",
      text: "Remove resource",
    });
    const closeBtn = createElement("button", {
      className: "modal-close",
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    header.appendChild(title);
    header.appendChild(closeBtn);

    const body = createElement("div", { className: "modal-body" });
    const message = createElement("p", {
      className: "modal-warning-text",
      text: `Are you sure you want to remove ${resource.name}? This will not affect existing project team members, but it will no longer appear as a predefined resource.`,
    });

    const actions = createElement("div", { className: "form-actions modal-actions" });
    const cancelBtn = createElement("button", {
      className: "btn ghost",
      text: "Cancel",
    }) as HTMLButtonElement;
    cancelBtn.type = "button";
    const confirmBtn = createElement("button", {
      className: "btn danger",
      text: "Remove resource",
    }) as HTMLButtonElement;
    confirmBtn.type = "button";

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);

    body.appendChild(message);
    body.appendChild(actions);

    modal.appendChild(header);
    modal.appendChild(body);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });
    cancelBtn.addEventListener("click", () => {
      closeModal();
    });

    confirmBtn.addEventListener("click", async () => {
      if (supabase) {
        const { error } = await supabase.from("resources").delete().eq("id", resource.id);
        if (error) {
          alert(`Error deleting resource: ${error.message}`);
          return;
        }
      }
      resources = resources.filter((r) => r.id !== resource.id);
      closeModal();
      render();
    });
  }

  const controlsRow = createElement("div", { className: "resources-controls" });
  const searchInput = createElement("input") as HTMLInputElement;
  searchInput.type = "search";
  searchInput.placeholder = "Search by name or email";
  searchInput.className = "resources-search";

  const roleFilterSelect = createElement("select") as HTMLSelectElement;
  roleFilterSelect.className = "resources-filter";
  const allOption = createElement("option", { text: "All roles" }) as HTMLOptionElement;
  allOption.value = "";
  roleFilterSelect.appendChild(allOption);
  const uniqueRoles = Array.from(
    new Set(resources.map((r) => r.mercerRole).filter((r) => r && r.trim().length > 0)),
  ).sort();
  uniqueRoles.forEach((role) => {
    const opt = createElement("option", { text: role }) as HTMLOptionElement;
    opt.value = role;
    roleFilterSelect.appendChild(opt);
  });

  controlsRow.appendChild(searchInput);
  controlsRow.appendChild(roleFilterSelect);
  section.appendChild(controlsRow);

  const tableWrapper = createElement("div", { className: "table-wrapper" });
  const tableScroll = createElement("div", { className: "table-scroll" });
  const table = document.createElement("table");

  const thead = document.createElement("thead");
  const headerRowTable = document.createElement("tr");
  ["Name", "Mercer role", "Halo email", "Default rate"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    if (label === "Default rate") {
      th.classList.add("cell-right");
    }
    headerRowTable.appendChild(th);
  });
  const actionsHeader = document.createElement("th");
  actionsHeader.className = "cell-actions actions-header";
  const gearBtn = createElement("button", {
    className: "icon-button",
    text: "⚙",
  }) as HTMLButtonElement;
  gearBtn.type = "button";
  actionsHeader.appendChild(gearBtn);
  headerRowTable.appendChild(actionsHeader);
  thead.appendChild(headerRowTable);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  function closeAllActionMenus() {
    const openMenus = document.querySelectorAll<HTMLElement>(".actions-menu.visible");
    openMenus.forEach((menuEl) => menuEl.classList.remove("visible"));
  }

  function renderRows() {
    tbody.innerHTML = "";

    const query = searchInput.value.trim().toLowerCase();
    const roleFilter = roleFilterSelect.value;

    const filtered = resources.filter((resource) => {
      const matchesQuery =
        !query ||
        resource.name.toLowerCase().includes(query) ||
        (resource.haloEmail ?? "").toLowerCase().includes(query);
      const matchesRole = !roleFilter || resource.mercerRole === roleFilter;
      return matchesQuery && matchesRole;
    });

    const total = filtered.length;

    if (currentPage < 1) currentPage = 1;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > maxPage) currentPage = maxPage;

    if (filtered.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = "No resources match your filters.";
      td.className = "empty-state";
      emptyRow.appendChild(td);
      tbody.appendChild(emptyRow);
      return;
    }

    const startIndex = (currentPage - 1) * pageSize;
    const pageItems = filtered.slice(startIndex, startIndex + pageSize);

    pageItems.forEach((resource) => {
      const row = document.createElement("tr");

      const nameTd = document.createElement("td");
      nameTd.textContent = resource.name;
      row.appendChild(nameTd);

      const roleTd = document.createElement("td");
      roleTd.textContent = resource.mercerRole || "—";
      row.appendChild(roleTd);

      const emailTd = document.createElement("td");
      emailTd.textContent = resource.haloEmail || "—";
      row.appendChild(emailTd);

      const rateTd = document.createElement("td");
      rateTd.textContent = (resource.defaultRate ?? 0).toFixed(2);
      rateTd.classList.add("cell-right");
      row.appendChild(rateTd);

      const actionsTd = document.createElement("td");
      actionsTd.className = "cell-actions";
      const menuWrapper = createElement("div", { className: "actions-menu-wrapper" });
      const menuTrigger = createElement("button", {
        className: "icon-button",
        text: "⋮",
      }) as HTMLButtonElement;
      menuTrigger.type = "button";

      const menu = createElement("div", { className: "actions-menu" });
      const editAction = createElement("button", {
        className: "actions-menu-item",
        text: "Edit",
      }) as HTMLButtonElement;
      const deleteAction = createElement("button", {
        className: "actions-menu-item actions-menu-item-danger",
        text: "Remove",
      }) as HTMLButtonElement;

      editAction.type = "button";
      deleteAction.type = "button";

      editAction.addEventListener("click", () => {
        openResourceModal(resource);
      });

      deleteAction.addEventListener("click", async () => {
        closeAllActionMenus();
        openDeleteResourceModal(resource);
      });

      menu.appendChild(editAction);
      menu.appendChild(deleteAction);

      menuTrigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const willOpen = !menu.classList.contains("visible");
        closeAllActionMenus();
        if (willOpen) {
          menu.classList.add("visible");
        }
      });

      menu.addEventListener("click", (event) => {
        event.stopPropagation();
      });

      menuWrapper.appendChild(menuTrigger);
      menuWrapper.appendChild(menu);
      actionsTd.appendChild(menuWrapper);
      row.appendChild(actionsTd);

      tbody.appendChild(row);
    });
  }

  renderRows();
  document.addEventListener("click", () => {
    closeAllActionMenus();
  });

  searchInput.addEventListener("input", () => {
    currentPage = 1;
    renderRows();
  });

  roleFilterSelect.addEventListener("change", () => {
    currentPage = 1;
    renderRows();
  });

  table.appendChild(tbody);
  tableScroll.appendChild(table);
  tableWrapper.appendChild(tableScroll);
  section.appendChild(tableWrapper);

  const pager = createElement("div", { className: "pager" });
  const pagerInfo = createElement("span", { className: "pager-info" });
  const pagerControls = createElement("div", { className: "pager-controls" });
  const prevBtn = createElement("button", {
    className: "pager-button",
    text: "Previous",
  }) as HTMLButtonElement;
  prevBtn.type = "button";
  const nextBtn = createElement("button", {
    className: "pager-button",
    text: "Next",
  }) as HTMLButtonElement;
  nextBtn.type = "button";

  pagerControls.appendChild(prevBtn);
  pagerControls.appendChild(nextBtn);
  pager.appendChild(pagerInfo);
  pager.appendChild(pagerControls);
  section.appendChild(pager);

  function updatePager() {
    const query = searchInput.value.trim().toLowerCase();
    const roleFilter = roleFilterSelect.value;
    const filtered = resources.filter((resource) => {
      const matchesQuery =
        !query ||
        resource.name.toLowerCase().includes(query) ||
        (resource.haloEmail ?? "").toLowerCase().includes(query);
      const matchesRole = !roleFilter || resource.mercerRole === roleFilter;
      return matchesQuery && matchesRole;
    });
    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > maxPage) currentPage = maxPage;
    const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    const end = Math.min(currentPage * pageSize, total);

    pagerInfo.textContent =
      total === 0
        ? "No resources"
        : `Showing ${start}–${end} of ${total} resources · Page ${currentPage} of ${maxPage}`;

    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= maxPage;
  }

  prevBtn.addEventListener("click", () => {
    if (currentPage <= 1) return;
    currentPage -= 1;
    renderRows();
    updatePager();
  });

  nextBtn.addEventListener("click", () => {
    const query = searchInput.value.trim().toLowerCase();
    const roleFilter = roleFilterSelect.value;
    const filtered = resources.filter((resource) => {
      const matchesQuery =
        !query ||
        resource.name.toLowerCase().includes(query) ||
        (resource.haloEmail ?? "").toLowerCase().includes(query);
      const matchesRole = !roleFilter || resource.mercerRole === roleFilter;
      return matchesQuery && matchesRole;
    });
    const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (currentPage >= maxPage) return;
    currentPage += 1;
    renderRows();
    updatePager();
  });

  updatePager();

  return section;
}

function renderPortfoliosSection(): HTMLElement {
  const section = createElement("section");

  const header = createElement("div", { className: "panel-header" });
  header.appendChild(createElement("h2", { text: "Portfolios" }));
  header.appendChild(
    createElement("p", {
      className: "panel-subtitle",
      text: "Create and manage portfolios.",
    }),
  );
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

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = nameInput.value.trim();
    const client = clientInput.value.trim();
    const existingId = hiddenIdInput.value ? Number(hiddenIdInput.value) : null;

    if (!name || !client) {
      alert("Please enter portfolio name and client.");
      return;
    }

    if (existingId != null) {
      if (!supabase) {
        projects = projects.map((project) =>
          project.id === existingId ? { ...project, name, type } : project,
        );
        return;
      }

      const { error } = await supabase
        .from("portfolios")
        .update({ name, client })
        .eq("id", existingId);
      if (error) {
        alert(`Error updating portfolio: ${error.message}`);
        return;
      }

      portfolios = portfolios.map((p) =>
        p.id === existingId ? { ...p, name, client } : p,
      );
    } else {
      if (!supabase) {
        projects.push({
          id: projectIdCounter++,
          name,
          type,
          portfolioId: selectedPortfolioId!,
        });
        return;
      }

      const { data, error } = await supabase
        .from("portfolios")
        .insert({ name, client })
        .select("id, name, client")
        .single();
      if (error || !data) {
        alert(`Error creating portfolio: ${error?.message ?? "Unknown error"}`);
        return;
      }
      const newPortfolio: Portfolio = {
        id: data.id,
        name: data.name,
        client: data.client,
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
      deleteBtn.addEventListener("click", async () => {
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

        if (supabase) {
          const { error } = await supabase.from("portfolios").delete().eq("id", portfolio.id);
          if (error) {
            alert(`Error deleting portfolio: ${error.message}`);
            return;
          }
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
  header.appendChild(
    createElement("p", {
      className: "panel-subtitle",
      text: "Create and manage projects for a selected portfolio.",
    }),
  );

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

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = nameInput.value.trim();
    const type = typeSelect.value as ProjectType | "";
    const existingId = hiddenIdInput.value ? Number(hiddenIdInput.value) : null;

    if (!name || !type) {
      alert("Please enter project name and type.");
      return;
    }

    if (existingId != null) {
      const { error } = await supabase
        .from("projects")
        .update({ name, type })
        .eq("id", existingId);
      if (error) {
        alert(`Error updating project: ${error.message}`);
        return;
      }

      projects = projects.map((project) =>
        project.id === existingId ? { ...project, name, type } : project,
      );
    } else {
      const { data, error } = await supabase
        .from("projects")
        .insert({ name, type, portfolio_id: selectedPortfolioId! })
        .select("id, name, type, portfolio_id")
        .single();
      if (error || !data) {
        alert(`Error creating project: ${error?.message ?? "Unknown error"}`);
        return;
      }
      projects.push({
        id: data.id,
        name: data.name,
        type: data.type as ProjectType,
        portfolioId: data.portfolio_id,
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
      deleteBtn.addEventListener("click", async () => {
        if (!confirm("Are you sure you want to delete this project?")) {
          return;
        }
        if (supabase) {
          const { error } = await supabase.from("projects").delete().eq("id", project.id);
          if (error) {
            alert(`Error deleting project: ${error.message}`);
            return;
          }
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
