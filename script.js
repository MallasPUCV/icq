document.addEventListener("DOMContentLoaded", () => {
    const grid = document.getElementById("grid");
    const progressText = document.getElementById("progress-text");
    const progressFill = document.getElementById("progress-fill");
    const creditsText = document.getElementById("credits-text");

    // ===== CLAVE LOCALSTORAGE ICQ =====
    const STORAGE_KEY = "approvedCourses_ICQ";

    // ===== CARGAR APROBADOS =====
    let approved = [];

    try {
        approved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
        approved = [];
    }

    // ===== LISTA REAL DE RAMOS =====
    const allCourses = [];
    const courseMap = {};

    for (let sem in semesters) {
        semesters[sem].forEach(course => {
            allCourses.push(course.code);
            courseMap[course.code] = course;
        });
    }

    // ===== LIMPIEZA AUTOMÁTICA =====
    approved = approved.filter(code => allCourses.includes(code));

    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(approved)
    );

    // =========================================================
    // ===== ESTADO TEMPORAL DEL MODO EDICIÓN ==================
    // =========================================================

    let editMode = false;
    let editBaseApproved = null;
    let editApproved = null;
    let unlockProvisionalCourses = false;

    function getActiveApproved() {
        return editMode ? editApproved : approved;
    }

    // =========================================================
    // ===== BOTÓN MODO EDICIÓN, SWITCH Y DESCARGA =============
    // =========================================================

    const editButtonContainer = document.createElement("div");
    editButtonContainer.id = "edit-mode-container";

    const editButton = document.createElement("button");
    editButton.id = "edit-mode-button";
    editButton.type = "button";
    editButton.className = "edit-mode-button";
    editButton.textContent = "Activar modo edición";

    editButtonContainer.appendChild(editButton);

    // ===== SWITCH PARA DESBLOQUEAR RAMOS DURANTE LA EDICIÓN =====
    const unlockCoursesContainer = document.createElement("div");
    unlockCoursesContainer.id = "unlock-courses-container";
    unlockCoursesContainer.style.display = "none";

    const unlockCoursesLabel = document.createElement("span");
    unlockCoursesLabel.textContent = "Desbloquear ramos";

    const unlockCoursesSwitch = document.createElement("label");
    unlockCoursesSwitch.className = "unlock-courses-switch";

    const unlockCoursesInput = document.createElement("input");
    unlockCoursesInput.type = "checkbox";
    unlockCoursesInput.setAttribute("aria-label", "Desbloquear ramos");

    const unlockCoursesSlider = document.createElement("span");
    unlockCoursesSlider.className = "unlock-courses-slider";

    unlockCoursesSwitch.appendChild(unlockCoursesInput);
    unlockCoursesSwitch.appendChild(unlockCoursesSlider);
    unlockCoursesContainer.appendChild(unlockCoursesLabel);
    unlockCoursesContainer.appendChild(unlockCoursesSwitch);
    editButtonContainer.appendChild(unlockCoursesContainer);

    // ===== BOTÓN DESCARGAR ESTADO DE LA MALLA =====
    // Queda debajo del modo edición y, al activarlo, debajo del switch.
    const downloadButton = document.createElement("button");
    downloadButton.id = "download-status-button";
    downloadButton.type = "button";
    downloadButton.className = "download-status-button";
    downloadButton.textContent = "Descargar estado de la malla";
    editButtonContainer.appendChild(downloadButton);

    // ===== EN CELULAR, LOS CONTROLES VAN AL FINAL (DESPUÉS DEL ÚLTIMO SEMESTRE) =====
    // En computador quedan arriba a la derecha.
    const mobileQuery = window.matchMedia("(max-width: 600px)");

    function placeControls() {
        if (mobileQuery.matches) {
            document.body.append(editButtonContainer);
        } else {
            document.body.prepend(editButtonContainer);
        }
    }

    placeControls();
    mobileQuery.addEventListener("change", placeControls);

    unlockCoursesInput.addEventListener("change", () => {
        unlockProvisionalCourses = unlockCoursesInput.checked;
        render();
    });

    editButton.addEventListener("click", () => {
        if (editMode) {
            // Descartar los cambios temporales y volver a los ramos guardados.
            editMode = false;
            editBaseApproved = null;
            editApproved = null;
            unlockProvisionalCourses = false;
            unlockCoursesInput.checked = false;
            unlockCoursesContainer.style.display = "none";
            editButton.textContent = "Activar modo edición";
            editButton.classList.remove("active");
        } else {
            // La edición comienza con una copia de los ramos aprobados actuales.
            editMode = true;
            editBaseApproved = new Set(approved);
            editApproved = [...approved];
            unlockProvisionalCourses = false;
            unlockCoursesInput.checked = false;
            unlockCoursesContainer.style.display = "flex";
            editButton.textContent = "Salir del modo edición";
            editButton.classList.add("active");
        }

        render();
    });

    // =========================================================
    // ===== CRÉDITOS ==========================================
    // =========================================================

    function calculateApprovedCredits(courseList = getActiveApproved()) {
        let total = 0;

        for (let sem in semesters) {
            semesters[sem].forEach(course => {
                if (courseList.includes(course.code)) {
                    total += Number(course.credits) || 0;
                }
            });
        }

        return total;
    }

    function calculateTotalCredits() {
        let total = 0;

        for (let sem in semesters) {
            semesters[sem].forEach(course => {
                total += Number(course.credits) || 0;
            });
        }

        return total;
    }

    // =========================================================
    // ===== VALIDAR PRERREQUISITOS ============================
    // =========================================================

    // Con el modo edición activo y el switch "Desbloquear ramos" apagado,
    // solo cuentan los ramos que ya estaban aprobados al entrar.
    function countsOnlyBaseApproved() {
        return editMode && !unlockProvisionalCourses;
    }

    function isPrerequisiteApproved(code) {
        const activeApproved = getActiveApproved();

        if (countsOnlyBaseApproved()) {
            return editBaseApproved.has(code) && activeApproved.includes(code);
        }

        // Con el switch encendido, también cuentan los ramos provisionales.
        return activeApproved.includes(code);
    }

    // Créditos que cuentan para desbloquear ramos con créditos mínimos
    // (misma regla que los prerrequisitos).
    function creditsForUnlock() {
        if (countsOnlyBaseApproved()) {
            return calculateApprovedCredits(
                getActiveApproved().filter(c => editBaseApproved.has(c))
            );
        }

        return calculateApprovedCredits();
    }

    function isUnlocked(course) {

        const prereqs = course.prereq || [];

        // Todos los prerrequisitos deben estar aprobados
        const prereqOk = prereqs.every(
            prereq => isPrerequisiteApproved(prereq)
        );

        // Créditos mínimos, si el ramo los requiere
        const creditsOk = course.minCredits
            ? creditsForUnlock() >= course.minCredits
            : true;

        return prereqOk && creditsOk;
    }

    // =========================================================
    // ===== DESAPROBACIÓN EN CASCADA ==========================
    // =========================================================

    function removeWithDependentsFrom(courseList, code) {

        const toRemove = new Set([code]);

        let changed = true;

        while (changed) {

            changed = false;

            courseList.forEach(c => {

                const prereq =
                    courseMap[c]?.prereq || [];

                if (
                    prereq.some(p => toRemove.has(p)) &&
                    !toRemove.has(c)
                ) {
                    toRemove.add(c);
                    changed = true;
                }
            });
        }

        return courseList.filter(
            c => !toRemove.has(c)
        );
    }

    function removeWithDependents(code) {
        if (editMode) {
            editApproved = removeWithDependentsFrom(editApproved, code);
        } else {
            approved = removeWithDependentsFrom(approved, code);
        }
    }

    // =========================================================
    // ===== ACTUALIZAR PROGRESO ===============================
    // =========================================================

    function updateProgress() {

        const approvedCredits =
            calculateApprovedCredits();

        const totalCredits =
            calculateTotalCredits();

        const approvedCourses =
            getActiveApproved().length;

        const totalCourses =
            allCourses.length;

        const percent =
            totalCredits === 0
                ? 0
                : (
                    (approvedCredits / totalCredits) * 100
                ).toFixed(1);

        progressFill.style.width =
            percent + "%";

        progressText.textContent =
            `Progreso: ${percent}%`;

        creditsText.innerHTML = `
            Créditos aprobados:
            ${approvedCredits} / ${totalCredits}
            <br>
            Ramos aprobados:
            ${approvedCourses} / ${totalCourses}
        `;
    }

    // =========================================================
    // ===== RENDER PRINCIPAL ==================================
    // =========================================================

    function render() {

        grid.innerHTML = "";

        const activeApproved = getActiveApproved();

        for (let sem = 1; sem <= 11; sem++) {

            if (!semesters[sem]) continue;

            const semDiv =
                document.createElement("div");

            semDiv.className =
                "semester";

            // ===== TÍTULO SEMESTRE =====

            const title =
                document.createElement("h2");

            title.textContent =
                `S${sem}`;

            title.classList.add("semester-title");

            // Clic en el título: aprueba todos los ramos desbloqueados
            // y sin aprobar del semestre; si no queda ninguno, desmarca
            // los aprobados del semestre (con cascada).
            title.addEventListener("click", () => {

                const courses = semesters[sem];

                const availableCourses = courses.filter(course =>
                    isUnlocked(course) &&
                    !getActiveApproved().includes(course.code)
                );

                if (availableCourses.length > 0) {

                    availableCourses.forEach(course => {
                        const currentApproved = getActiveApproved();
                        if (!currentApproved.includes(course.code)) {
                            currentApproved.push(course.code);
                        }
                    });

                } else {

                    courses.forEach(course => {
                        if (getActiveApproved().includes(course.code)) {
                            removeWithDependents(course.code);
                        }
                    });
                }

                // En modo edición nunca se guarda.
                if (!editMode) {
                    localStorage.setItem(
                        STORAGE_KEY,
                        JSON.stringify(approved)
                    );
                }

                render();
            });

            semDiv.appendChild(title);

            // =================================================
            // ===== RAMOS =====================================
            // =================================================

            semesters[sem].forEach(course => {

                const div =
                    document.createElement("div");

                div.classList.add("course");

                // =================================================
                // ===== COLORES POR SIGLA ========================
                // =================================================

                if (course.code.startsWith("MAT"))
                    div.classList.add("mat");

                if (course.code.startsWith("EIQ"))
                    div.classList.add("eiq");

                if (course.code.startsWith("ING"))
                    div.classList.add("ing");

                if (course.code.startsWith("QUI"))
                    div.classList.add("qui");

                if (course.code.startsWith("FIS"))
                    div.classList.add("fis");

                if (course.code.startsWith("FIN"))
                    div.classList.add("fin");

                if (course.code.startsWith("ICA"))
                    div.classList.add("ica");

                if (
                    course.code.startsWith("ICR") ||
                    course.code.startsWith("IER") ||
                    course.code.startsWith("FOFU")
                ) {
                    div.classList.add("rosado");
                }

                if (
                    course.code.startsWith("OPT1") ||
                    course.code.startsWith("OPT2") ||
                    course.code.startsWith("OPT3")
                ) {
                    div.classList.add("opt");
                }

                // =================================================
                // ===== INFORMACIÓN DEL RAMO =====================
                // =================================================

                div.innerHTML = `
                    <strong>${course.code}</strong><br>
                    ${course.name}<br>
                    <small>${course.credits} créditos</small>
                `;

                // =================================================
                // ===== ESTADO DEL RAMO ==========================
                // =================================================

                const unlocked =
                    isUnlocked(course);

                if (activeApproved.includes(course.code)) {

                    div.classList.add("approved");

                    // Los ramos agregados durante la edición llevan línea azul.
                    if (editMode && !editBaseApproved.has(course.code)) {
                        div.classList.add("provisional");
                    }

                } else if (unlocked) {

                    div.classList.add("available");

                } else {

                    div.classList.add("locked");
                }

               // =================================================
// ===== BOTÓN PRERREQUISITOS =====================
// =================================================

const prereqs = course.prereq || [];

// Solo crear flecha si tiene prerrequisitos
if (prereqs.length > 0) {

    const prereqButton =
        document.createElement("button");

    prereqButton.className =
        "prereq-button";

    prereqButton.type =
        "button";

    prereqButton.textContent =
        "▼";

    // Evita que al tocar la flecha
    // se marque/desmarque el ramo
    prereqButton.addEventListener(
        "click",
        (event) => {

            event.stopPropagation();

            const existing =
                div.querySelector(
                    ".prereq-container"
                );

            if (existing) {

                existing.remove();

                prereqButton.textContent =
                    "▼";

                return;
            }

            // ================================
            // CREAR PANEL
            // ================================

            const prereqContainer =
                document.createElement("div");

            prereqContainer.className =
                "prereq-container";

            const prereqTitle =
                document.createElement("div");

            prereqTitle.className =
                "prereq-title";

            prereqTitle.textContent =
                "Prerrequisitos:";

            prereqContainer.appendChild(
                prereqTitle
            );

            // ================================
            // MOSTRAR PRERREQUISITOS
            // ================================

            prereqs.forEach(req => {

                const item =
                    document.createElement("div");

                item.classList.add(
                    "prereq-item"
                );

                const reqCourse =
                    courseMap[req];

                const isApproved =
                    isPrerequisiteApproved(req);

                if (isApproved) {

                    item.classList.add(
                        "prereq-approved"
                    );

                } else {

                    item.classList.add(
                        "prereq-not-approved"
                    );
                }

                if (reqCourse) {

                    item.textContent =
                        `${req} - ${reqCourse.name}`;

                } else {

                    item.textContent =
                        req;
                }

                prereqContainer.appendChild(
                    item
                );
            });

            div.appendChild(
                prereqContainer
            );

            prereqButton.textContent =
                "▲";
        }
    );

    div.appendChild(
        prereqButton
    );
}

                // =================================================
                // ===== CLICK PARA APROBAR / DESAPROBAR ==========
                // =================================================
                // Funciona en todos los ramos, también los bloqueados.

                div.addEventListener(
                    "click",
                    () => {

                        if (
                            getActiveApproved().includes(
                                course.code
                            )
                        ) {

                            removeWithDependents(
                                course.code
                            );

                        } else {

                            getActiveApproved().push(
                                course.code
                            );
                        }

                        // En modo edición nunca se guarda.
                        if (!editMode) {
                            localStorage.setItem(
                                STORAGE_KEY,
                                JSON.stringify(
                                    approved
                                )
                            );
                        }

                        render();
                    }
                );

                semDiv.appendChild(div);
            });

            grid.appendChild(semDiv);
        }

        updateProgress();
    }

    // =========================================================
    // ===== GENERAR Y DESCARGAR ESTADO DE LA MALLA ============
    // =========================================================

    function formatCourse(course) {
        return `${course.code} - ${course.name} (${course.credits} créditos)`;
    }

    function buildStatusReport() {
        const activeApproved = getActiveApproved();
        const aprobados = [];
        const pendientes = [];
        const desbloqueados = [];
        const bloqueados = [];

        for (let sem = 1; sem <= 11; sem++) {
            if (!semesters[sem]) continue;
            semesters[sem].forEach(course => {
                const entry = { sem, course };
                if (activeApproved.includes(course.code)) {
                    aprobados.push(entry);
                    return;
                }
                pendientes.push(entry);
                if (isUnlocked(course)) {
                    desbloqueados.push(entry);
                } else {
                    bloqueados.push(entry);
                }
            });
        }

        const now = new Date();
        const fecha = now.toLocaleString("es-CL");
        const lines = [];
        const section = (title, list, extra) => {
            lines.push("");
            lines.push(`== ${title} (${list.length}) ==`);
            if (list.length === 0) {
                lines.push("  (ninguno)");
                return;
            }
            let lastSem = null;
            list.forEach(({ sem, course }) => {
                if (sem !== lastSem) {
                    lines.push(`  Semestre ${sem}:`);
                    lastSem = sem;
                }
                lines.push(`    - ${formatCourse(course)}${extra ? extra(course) : ""}`);
            });
        };

        lines.push("ESTADO DE LA MALLA - INGENIERÍA CIVIL QUÍMICA (icq)");
        lines.push(`Generado: ${fecha}`);
        if (editMode) {
            lines.push("OJO: generado en MODO EDICIÓN (incluye ramos marcados provisionalmente).");
        }
        lines.push(`Créditos aprobados: ${calculateApprovedCredits()} / ${calculateTotalCredits()}`);
        lines.push(`Ramos aprobados: ${aprobados.length} / ${allCourses.length}`);

        lines.push("");
        lines.push("== RESUMEN PARA ARMAR HORARIO (skill crear-horario) ==");
        lines.push("Carrera: icq");
        lines.push(`Aprobados (códigos): ${aprobados.map(e => e.course.code).join(",") || "(ninguno)"}`);
        lines.push(`Desbloqueados sin aprobar (códigos): ${desbloqueados.map(e => e.course.code).join(",") || "(ninguno)"}`);

        section("RAMOS APROBADOS", aprobados);
        section("RAMOS QUE FALTAN POR APROBAR", pendientes);
        section("RAMOS DESBLOQUEADOS (se pueden tomar)", desbloqueados);
        section("RAMOS QUE FALTAN POR DESBLOQUEAR", bloqueados, course => {
            const faltan = (course.prereq || []).filter(req => !isPrerequisiteApproved(req));
            const extras = [];
            if (faltan.length > 0) {
                const textos = faltan.map(req =>
                    activeApproved.includes(req)
                        ? `${req} (marcado provisional; activa "Desbloquear ramos" para contarlo)`
                        : req
                );
                extras.push(`falta: ${textos.join(", ")}`);
            }
            if (course.minCredits) {
                const creditos = creditsForUnlock();
                if (creditos < course.minCredits) {
                    let texto = `falta: ${course.minCredits} créditos aprobados (tienes ${creditos})`;
                    if (calculateApprovedCredits() >= course.minCredits) {
                        texto += `; con los ramos provisionales llegas a ${calculateApprovedCredits()}, activa "Desbloquear ramos" para contarlos`;
                    }
                    extras.push(texto);
                }
            }
            return extras.length > 0 ? `  [${extras.join("; ")}]` : "";
        });

        return lines.join("\n") + "\n";
    }

    downloadButton.addEventListener("click", () => {
        const content = buildStatusReport();
        const blob = new Blob(["\uFEFF" + content], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const now = new Date();
        const today = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-");

        const link = document.createElement("a");
        link.href = url;
        link.download = `estado_malla_ICQ_${today}.txt`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    });

    render();
});
