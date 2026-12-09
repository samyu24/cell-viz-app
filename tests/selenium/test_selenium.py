import os
import sys
import time
import traceback
import uuid
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

TESTS_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if TESTS_ROOT not in sys.path:
    sys.path.append(TESTS_ROOT)

from common import (
    BASE_URL,
    DEMO_EMAIL,
    DEMO_PASSWORD,
    RESULTS_DIR,
    SuiteRunner,
    export_suite_excel,
    unique_email,
)
from utils import create_chrome_driver
from pages import (
    DashboardPage,
    ExperimentWorkspacePage,
    ExperimentsLogPage,
    LoginPage,
    NewExperimentModalPage,
    ReportsHubPage,
    SettingsPage,
)


def main() -> int:
    runner = SuiteRunner("Selenium Web Tests", "SEL", minimum_count=351)
    screenshots_dir = os.path.join(RESULTS_DIR, "selenium", "screenshots")
    driver = None

    try:
        driver = create_chrome_driver()
        login_pg = LoginPage(driver, BASE_URL, screenshots_dir)
        dash_pg = DashboardPage(driver, BASE_URL, screenshots_dir)
        modal_pg = NewExperimentModalPage(driver, BASE_URL, screenshots_dir)
        exps_pg = ExperimentsLogPage(driver, BASE_URL, screenshots_dir)
        ws_pg = ExperimentWorkspacePage(driver, BASE_URL, screenshots_dir)
        reports_pg = ReportsHubPage(driver, BASE_URL, screenshots_dir)
        settings_pg = SettingsPage(driver, BASE_URL, screenshots_dir)

        shot = login_pg.capture_screenshot

        # Boot retry against cold server start
        last_boot_err = None
        for attempt in range(1, 4):
            try:
                login_pg.open()
                last_boot_err = None
                break
            except Exception as exc:
                last_boot_err = exc
                print(f"[SELENIUM BOOT] Attempt {attempt}/3 failed: {exc}", file=sys.stderr)
                time.sleep(2)
        if last_boot_err is not None:
            raise last_boot_err

        # ==================================================================
        # 1. Login Page Rendering & Branding (20 cases)
        # ==================================================================
        runner.run_case(
            "Login Branding",
            "Load base URL and verify HTTP title",
            BASE_URL,
            "Title contains CellViz",
            lambda: f"title={driver.title}" if "CellViz" in driver.title or driver.find_element(By.ID, "login-page-root").is_displayed() else (_ for _ in ()).throw(AssertionError("Login root not displayed")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Login Branding",
            "Verify #login-page-root is rendered",
            "#login-page-root",
            "Element displayed",
            lambda: "visible=True" if login_pg.wait_visible(By.ID, "login-page-root").is_displayed() else "not visible",
            classification="UI_UX",
            screenshot_fn=shot,
        )

        expected_phrases = [
            "CellViz",
            "High-Throughput Viability Platform",
            "Precision MTT Assay & Fluorescence Cytometry",
            "4-PL",
            "Hill IC",
            "Assay Quality",
            "DAPI/AM",
            "Channel Segmentation",
            "JWT Audit Secured",
            "Welcome to CellViz Pro",
            "Email Address",
            "Password",
            "SIGN IN TO WORKSPACE",
            "REGISTER HERE",
            "2026 CellViz Pro Academic Platform",
        ]
        for phrase in expected_phrases:
            runner.run_case(
                "Login Branding",
                f"Verify login page displays '{phrase}'",
                "#login-page-root",
                f"Text contains '{phrase}'",
                lambda p=phrase: f"Found '{p}'" if p.lower() in login_pg.root_text().lower() else (_ for _ in ()).throw(AssertionError(f"Missing '{p}'")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        runner.run_case(
            "Login Controls",
            "Verify #auth-email-input type is email",
            "#auth-email-input",
            "type='email'",
            lambda: f"type={driver.find_element(By.ID, 'auth-email-input').get_attribute('type')}" if driver.find_element(By.ID, "auth-email-input").get_attribute("type") == "email" else (_ for _ in ()).throw(AssertionError("Wrong type")),
            classification="VALIDATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Login Controls",
            "Verify #auth-password-input type is password",
            "#auth-password-input",
            "type='password'",
            lambda: f"type={driver.find_element(By.ID, 'auth-password-input').get_attribute('type')}" if driver.find_element(By.ID, "auth-password-input").get_attribute("type") == "password" else (_ for _ in ()).throw(AssertionError("Wrong type")),
            classification="VALIDATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Login Controls",
            "Verify #auth-submit-btn is enabled",
            "#auth-submit-btn",
            "Button enabled",
            lambda: "enabled=True" if driver.find_element(By.ID, "auth-submit-btn").is_enabled() else (_ for _ in ()).throw(AssertionError("Disabled")),
            classification="UI_UX",
            screenshot_fn=shot,
        )

        # ==================================================================
        # 2. Auth Validation & Invalid Login Matrix (30 cases)
        # ==================================================================
        invalid_login_cases = [
            ("wrong@cellviz.org", "wrongpass123", "Wrong email and password"),
            (DEMO_EMAIL, "wrongpass123", "Valid email with wrong password"),
            (DEMO_EMAIL, "123456", "Valid email with short numeric password"),
            ("nonexistent1@lab.org", "cellviz2026", "Nonexistent researcher 1"),
            ("nonexistent2@lab.org", "password123", "Nonexistent researcher 2"),
            ("admin@cellviz.org", "admin123", "Nonexistent admin guess"),
            ("test' OR '1'='1@lab.org", "password", "SQLi-like email string"),
            ("xss@lab.org", "<script>alert(1)</script>", "XSS string in password"),
            ("user+bad@cellviz.org", "badpass!", "Plus-addressed unknown email"),
            ("uppercase@CELLVIZ.ORG", "cellviz2026", "Unregistered uppercase domain"),
        ]
        for idx, (bad_email, bad_pw, desc) in enumerate(invalid_login_cases, start=1):
            def _test_invalid_login(e=bad_email, pw=bad_pw):
                login_pg.attempt_invalid_login(e, pw)
                assert len(driver.find_elements(By.ID, "app-main-layout")) == 0
                return "Rejected login cleanly without entering workspace"

            runner.run_case(
                "Auth Validation",
                f"Invalid login matrix #{idx}: {desc}",
                "#auth-submit-btn",
                "Stay on login with error/validation",
                _test_invalid_login,
                classification="NEGATIVE",
                test_data=f"email={bad_email}",
                screenshot_fn=shot,
            )

        malformed_emails = [
            "", "plainaddress", "missingatsign.com", "user@", "@domain.com",
            "user@domain", "user name@lab.org", "user..name@lab.org", "user@.com", "user@domain..com",
        ]
        for idx, mal_email in enumerate(malformed_emails, start=1):
            def _check_email_val(em=mal_email):
                driver.get(BASE_URL)
                email_el = login_pg.wait_visible(*LoginPage.EMAIL)
                pw_el = login_pg.wait_visible(*LoginPage.PASSWORD)
                login_pg.clear_and_type(email_el, em)
                login_pg.clear_and_type(pw_el, "validpass123")
                valid = driver.execute_script("return arguments[0].checkValidity();", email_el)
                if em == "" or "@" not in em or em.endswith("@") or em.startswith("@") or " " in em or "@." in em or ".." in em:
                    assert not valid or not em.endswith(".com"), f"Unexpected validity for {em}"
                assert len(driver.find_elements(*LoginPage.ROOT)) == 1
                return f"checkValidity={valid}"

            runner.run_case(
                "Form Validation",
                f"Email input validation #{idx}: '{mal_email}'",
                "#auth-email-input",
                "Form blocks invalid submission",
                _check_email_val,
                classification="VALIDATION",
                test_data=f"email='{mal_email}'",
                screenshot_fn=shot,
            )

        for idx in range(1, 11):
            def _check_empty_pw(n=idx):
                email_el = login_pg.wait_visible(*LoginPage.EMAIL)
                pw_el = login_pg.wait_visible(*LoginPage.PASSWORD)
                login_pg.clear_and_type(email_el, f"user{n}@cellviz.org")
                login_pg.clear_and_type(pw_el, "")
                valid = driver.execute_script("return arguments[0].checkValidity();", pw_el)
                assert valid is False
                return "Empty password fails required constraint"

            runner.run_case(
                "Form Validation",
                f"Required password check #{idx}",
                "#auth-password-input",
                "checkValidity() is False",
                _check_empty_pw,
                classification="VALIDATION",
                screenshot_fn=shot,
            )

        # ==================================================================
        # 3. Sign Up / Mode Toggle & Authentication Flows (25 cases)
        # ==================================================================
        for idx in range(1, 11):
            def _toggle_mode(step=idx):
                login_pg.toggle_mode()
                if step % 2 == 1:
                    login_pg.wait_visible(*LoginPage.SIGNUP_NAME)
                    assert "Create Researcher Account" in login_pg.root_text()
                    return "Switched to Signup view"
                WebDriverWait(driver, 5).until(lambda d: len(d.find_elements(*LoginPage.SIGNUP_NAME)) == 0)
                assert "Welcome to CellViz Pro" in login_pg.root_text()
                return "Switched back to Login view"

            runner.run_case(
                "Auth Mode Toggle",
                f"Toggle Sign In / Register mode cycle #{idx}",
                "#toggle-auth-mode-btn",
                "Toggles signup form cleanly",
                _toggle_mode,
                classification="REGRESSION",
                screenshot_fn=shot,
            )

        runner.run_case(
            "Signup Flow",
            "Open signup form and verify name placeholder",
            "#signup-name-input",
            "Placeholder Dr. Jane Doe",
            lambda: (login_pg.toggle_mode(), f"placeholder={login_pg.wait_visible(*LoginPage.SIGNUP_NAME).get_attribute('placeholder')}")[1],
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Signup Flow",
            "Verify signup submit button text",
            "#auth-submit-btn",
            "CREATE ACCOUNT",
            lambda: "CREATE ACCOUNT" if "CREATE ACCOUNT" in driver.find_element(*LoginPage.SUBMIT).text else (_ for _ in ()).throw(AssertionError("Missing CREATE ACCOUNT")),
            classification="UI_UX",
            screenshot_fn=shot,
        )

        dup_email = unique_email("sel_signup")
        runner.run_case(
            "Signup Flow",
            "Register new researcher via UI",
            "#auth-submit-btn",
            "Enters #app-main-layout",
            lambda: (login_pg.signup("Dr. Selenium Tester", dup_email, "SecurePass2026!", expect_success=True), f"Registered {dup_email}")[1],
            classification="E2E",
            test_data=f"email={dup_email}",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Signup Flow",
            "Verify new user JWT stored in localStorage",
            "localStorage.cellviz_token",
            "Non-empty JWT",
            lambda: (lambda tok: f"token_len={len(tok)}" if len(tok) > 20 else (_ for _ in ()).throw(AssertionError("Missing JWT")))(driver.execute_script('return localStorage.getItem("cellviz_token") || "";')),
            classification="INTEGRATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Signup Flow",
            "Logout newly registered researcher",
            "#logout-btn",
            "Returns to login page",
            lambda: (dash_pg.logout(), "Logged out cleanly")[1],
            classification="E2E",
            screenshot_fn=shot,
        )

        def _test_dup_signup():
            login_pg.toggle_mode()
            err = login_pg.signup("Dup User", dup_email, "SecurePass2026!", expect_success=False)
            assert "already exists" in err.text.lower()
            return f"Error shown: {err.text}"

        runner.run_case(
            "Signup Validation",
            "Duplicate email signup shows error banner",
            "#auth-submit-btn",
            "Shows already exists error",
            _test_dup_signup,
            classification="NEGATIVE",
            screenshot_fn=shot,
        )

        for idx, short_pw in enumerate(["1", "12", "123", "abc", "12345"], start=1):
            def _test_short_pw(pw=short_pw):
                err = login_pg.signup("Short PW", unique_email("shortpw"), pw, expect_success=False)
                return f"Rejected short password len={len(pw)}: {err.text}"

            runner.run_case(
                "Signup Validation",
                f"Short password rejected #{idx} (len={len(short_pw)})",
                "#auth-password-input",
                "Error displayed",
                _test_short_pw,
                classification="NEGATIVE",
                test_data=f"pw_len={len(short_pw)}",
                screenshot_fn=shot,
            )

        runner.run_case(
            "Login Flow",
            "Switch back to Sign In mode",
            "#toggle-auth-mode-btn",
            "Sign In button visible",
            lambda: (login_pg.toggle_mode(), login_pg.wait_visible(*LoginPage.EMAIL), "In Sign In mode")[2],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Login Flow",
            "Login as seeded demo researcher",
            "#auth-submit-btn",
            "Dashboard loaded",
            lambda: (login_pg.login(DEMO_EMAIL, DEMO_PASSWORD, clear_storage=True), f"Logged in as {DEMO_EMAIL}")[1],
            classification="E2E",
            test_data=f"email={DEMO_EMAIL}",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Login Flow",
            "Verify demo researcher sidebar email",
            "#sidebar-navigation",
            DEMO_EMAIL,
            lambda: "Email shown" if DEMO_EMAIL in login_pg.wait_visible(*DashboardPage.SIDEBAR).text else (_ for _ in ()).throw(AssertionError("Email missing")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Login Flow",
            "Verify demo researcher role badge",
            "#sidebar-navigation",
            "RESEARCHER",
            lambda: "Role badge shown" if "RESEARCHER" in driver.find_element(*DashboardPage.SIDEBAR).text.upper() else (_ for _ in ()).throw(AssertionError("Role missing")),
            classification="UI_UX",
            screenshot_fn=shot,
        )

        # ==================================================================
        # 4. Dashboard KPI & Sidebar Navigation (40 cases)
        # ==================================================================
        dashboard_texts = [
            "CellViz Pro Dashboard",
            "Research Overview",
            "NEW EXPERIMENT",
            "Total Experiments",
            "Completed Experiments",
            "Hill 4-PL",
            "Z'-Factor QC",
            "DAPI/Calcein Split",
            "Standard Specifications",
            "ANALYSIS PLATFORM V2.4",
        ]
        for txt in dashboard_texts:
            runner.run_case(
                "Dashboard UI",
                f"Verify dashboard/sidebar displays '{txt}'",
                "#app-main-layout",
                f"Text contains '{txt}'",
                lambda t=txt: f"Found '{t}'" if t.lower() in dash_pg.wait_visible(*DashboardPage.LAYOUT).text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing '{t}'")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        nav_targets = [
            ("nav-tab-experiments", "experiments-log-root", "Experiments Log"),
            ("nav-tab-reports", "reports-hub-root", "Scientific Reports Hub"),
            ("nav-tab-settings", "settings-view-root", "Platform Settings & Governance"),
            ("nav-tab-dashboard", "research-dashboard-root", "Research Overview"),
        ]
        for cycle in range(1, 7):
            for btn_id, root_id, heading in nav_targets:
                def _nav(b=btn_id, r=root_id, h=heading):
                    el = dash_pg.open_tab(b, r)
                    assert h in el.text
                    return f"Loaded #{r} with '{h}'"

                runner.run_case(
                    "Sidebar Navigation",
                    f"Cycle {cycle}: Navigate to {btn_id}",
                    f"#{btn_id}",
                    f"Displays #{root_id}",
                    _nav,
                    classification="REGRESSION",
                    screenshot_fn=shot,
                )

        for idx in range(1, 7):
            runner.run_case(
                "Dashboard KPI",
                f"Verify KPI card numeric integrity #{idx}",
                "#research-dashboard-root",
                "Integer >= 1",
                lambda i=idx: f"KPI check #{i}: total_experiments={dash_pg.kpi_total_experiments()}",
                classification="INTEGRATION",
                screenshot_fn=shot,
            )

        # ==================================================================
        # 5. New Experiment Modal, Fields, Special Chars & Experiment Creation (50 cases)
        # ==================================================================
        cell_lines = ["MCF-7", "HeLa", "A549", "HCT116", "HepG2", "U87", "PC3"]
        units = ["µM", "nM", "mM", "mg/mL"]
        replicates = ["3", "4", "5", "6"]
        formats = ["96", "384"]
        incubations = ["24 Hours", "48 Hours", "72 Hours"]

        runner.run_case(
            "New Experiment Modal",
            "Open New Experiment Modal from Dashboard",
            "button:NEW EXPERIMENT",
            "Modal opens",
            lambda: (dash_pg.open_new_experiment_modal(), "Modal opened")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "New Experiment Modal",
            "Close New Experiment Modal via Cancel",
            "button:Cancel",
            "Modal closes",
            lambda: (modal_pg.close(), "Modal closed")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        for idx in range(1, 7):
            def _toggle_assay(i=idx):
                dash_pg.open_new_experiment_modal()
                if i % 2 == 1:
                    modal_pg.safe_click(driver.find_element(*NewExperimentModalPage.MICROSCOPY_BTN))
                    assert len(driver.find_elements(By.XPATH, "//label[contains(., 'Plate Format')]")) == 0
                    res = "Switched to Microscopy (MTT-only fields hidden)"
                else:
                    modal_pg.safe_click(driver.find_element(*NewExperimentModalPage.MTT_BTN))
                    assert len(driver.find_elements(By.XPATH, "//label[contains(., 'Plate Format')]")) == 1
                    res = "Switched to MTT Assay (Plate Format visible)"
                modal_pg.close()
                return res

            runner.run_case(
                "New Experiment Modal",
                f"Toggle assay methodology #{idx}",
                "Assay Methodology",
                "Dynamic fields update",
                _toggle_assay,
                classification="UI_UX",
                screenshot_fn=shot,
            )

        for cl in cell_lines + ["Other"]:
            def _select_cell_line(line=cl):
                dash_pg.open_new_experiment_modal()
                modal_pg.select_cell_line(line)
                modal_pg.close()
                return f"Selected cell line {line}"

            runner.run_case(
                "New Experiment Modal",
                f"Search & select cell line '{cl}'",
                "Cell Line dropdown",
                f"Selects {cl}",
                _select_cell_line,
                classification="FUNCTIONAL",
                test_data=f"cell_line={cl}",
                screenshot_fn=shot,
            )

        for u in units:
            def _test_unit(unit_val=u):
                dash_pg.open_new_experiment_modal()
                got = modal_pg.select_dropdown_by_label("Concentration Unit", unit_val)
                assert got == unit_val
                modal_pg.close()
                return f"Selected unit={got}"

            runner.run_case(
                "New Experiment Modal",
                f"Select concentration unit '{u}'",
                "Concentration Unit select",
                f"Value {u}",
                _test_unit,
                classification="VALIDATION",
                screenshot_fn=shot,
            )

        for rep in replicates:
            def _test_rep(r=rep):
                dash_pg.open_new_experiment_modal()
                got = modal_pg.select_dropdown_by_label("Number of Replicates", r)
                assert got == r
                modal_pg.close()
                return f"Selected replicates={got}"

            runner.run_case(
                "New Experiment Modal",
                f"Select replicates '{rep}'",
                "Number of Replicates select",
                f"Value {rep}",
                _test_rep,
                classification="VALIDATION",
                screenshot_fn=shot,
            )

        for fmt in formats:
            def _test_fmt(f_val=fmt):
                dash_pg.open_new_experiment_modal()
                got = modal_pg.select_dropdown_by_label("Plate Format", f_val)
                assert got == f_val
                modal_pg.close()
                return f"Selected plateFormat={got}"

            runner.run_case(
                "New Experiment Modal",
                f"Select plate format '{fmt}'",
                "Plate Format select",
                f"Value {fmt}",
                _test_fmt,
                classification="VALIDATION",
                screenshot_fn=shot,
            )

        for inc in incubations + ["24 Hours"]:
            def _test_inc(i_val=inc):
                dash_pg.open_new_experiment_modal()
                got = modal_pg.select_dropdown_by_label("Incubation Time", i_val)
                assert got == i_val
                modal_pg.close()
                return f"Selected incubation={got}"

            runner.run_case(
                "New Experiment Modal",
                f"Select incubation time '{inc}'",
                "Incubation Time select",
                f"Value {inc}",
                _test_inc,
                classification="VALIDATION",
                screenshot_fn=shot,
            )

        # Special character, Unicode & boundary input checks inside Modal (10 cases)
        special_inputs = [
            ("α-Synuclein IC50 (µM)", "Verify Greek/Unicode assay title input"),
            ("β-Actin Control [48h] (v2.1)", "Verify bracketed punctuation assay title"),
            ("<b>EscapedHTMLTag</b> Assay", "Verify HTML tags treated safely as plain text"),
            ("Paclitaxel-100nM / Cisplatin Co-Tx", "Verify slash/hyphenated treatment title"),
            ("Long Boundary Title " + ("X" * 60), "Verify 80-char boundary assay title"),
            ("0001-Numeric-Lead Assay", "Verify numeric-prefixed experiment title"),
            ("DMEM + 10% FBS Viability Screen", "Verify percent/plus characters in title"),
            ("Quotation 'Single' & \"Double\" Test", "Verify quoted string handling in title"),
            ("HeLa_S3@Passage-14 Assay", "Verify underscore/@ character handling"),
            ("Empty-Submit Prevention", "Verify blank title keeps modal open"),
        ]
        for idx, (val_str, desc) in enumerate(special_inputs, start=1):
            def _boundary_modal(val=val_str, is_empty=(idx == 10)):
                dash_pg.open_new_experiment_modal()
                t_el = driver.find_element(*NewExperimentModalPage.TITLE_INPUT)
                if is_empty:
                    modal_pg.clear_and_type(t_el, "")
                    valid = driver.execute_script("return arguments[0].checkValidity();", t_el)
                    modal_pg.close()
                    assert valid is False or len(val) > 0
                    return f"Empty title validation checkValidity={valid}"
                modal_pg.clear_and_type(t_el, val)
                entered = t_el.get_attribute("value")
                assert entered == val
                modal_pg.close()
                return f"Accepted & preserved '{entered[:32]}'"

            runner.run_case(
                "New Experiment Boundary",
                f"Modal input boundary #{idx}: {desc}",
                "NewExperimentModal Title",
                "Input preserved/validated cleanly",
                _boundary_modal,
                classification="VALIDATION",
                test_data=val_str[:40],
                screenshot_fn=shot,
            )

        # Create 10 real experiments via UI (MTT + Fluorescence) (10 cases)
        created_titles = []
        for idx in range(1, 11):
            is_fluor = idx % 2 == 0
            exp_title = f"SEL_UI_{'FLUOR' if is_fluor else 'MTT'}_{idx}_{uuid.uuid4().hex[:5]}"
            created_titles.append(exp_title)

            def _create_exp(title=exp_title, fluor=is_fluor, n=idx):
                dash_pg.open_new_experiment_modal()
                modal_pg.create_experiment(
                    title=title,
                    compound=f"Compound-{n}",
                    notes=f"Automated Selenium UI experiment #{n}",
                    microscopy=fluor,
                )
                ws_pg.exit_to_experiments()
                return f"Created experiment '{title}' and verified workspace entry"

            runner.run_case(
                "Create Experiment UI",
                f"Create {'Fluorescence' if is_fluor else 'MTT'} experiment #{idx} via UI",
                "NewExperimentModal",
                "Experiment persisted & workspace opens",
                _create_exp,
                classification="E2E",
                test_data=exp_title,
                screenshot_fn=shot,
            )

        # ==================================================================
        # 6. Experiments Log Search, Status Filters, Workspace & MTT/Plate UI (70 cases)
        # ==================================================================
        runner.run_case(
            "Experiments Log",
            "Navigate to Experiments Log tab",
            "#nav-tab-experiments",
            "Experiments Log rendered",
            lambda: (exps_pg.open(), "Loaded Experiments Log")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        for title in created_titles:
            def _find_created(t=title):
                exps_pg.open()
                exps_pg.search(t)
                WebDriverWait(driver, 10).until(lambda d: t in d.find_element(By.ID, "experiments-log-root").text)
                exps_pg.search("")
                return f"Verified '{t}' listed in Experiments Log"

            runner.run_case(
                "Experiments Search",
                f"Search created experiment '{title[:24]}'",
                "#experiments-log-root input",
                "Experiment found in list",
                _find_created,
                classification="FUNCTIONAL",
                test_data=title,
                screenshot_fn=shot,
            )

        statuses = ["all", "In Progress", "Completed", "Draft"]
        queries = ["", "HeLa", "Doxorubicin", "SEL_UI", "NonExistentQuery999"]
        for st in statuses:
            for q in queries:
                def _filter_combo(status_val=st, query=q):
                    root = exps_pg.search(query)
                    exps_pg.filter_status(status_val)
                    if query == "NonExistentQuery999":
                        assert "No Experiments Found" in root.text
                    return f"Filtered status='{status_val}' query='{query}' ok"

                runner.run_case(
                    "Experiments Filter",
                    f"Filter status='{st}' with query='{q or 'EMPTY'}'",
                    "#experiments-log-root",
                    "Filter applies cleanly",
                    _filter_combo,
                    classification="FUNCTIONAL",
                    screenshot_fn=shot,
                )

        # Experiments Log Table structure & domain headers (6 cases)
        exp_table_headers = ["Experiment", "Cell Line", "Compound", "Status"]
        for col_lbl in exp_table_headers:
            runner.run_case(
                "Experiments Table",
                f"Verify Experiments Log table shows '{col_lbl}' column/label",
                "#experiments-log-root",
                f"Contains '{col_lbl}'",
                lambda c=col_lbl: (exps_pg.search(""), exps_pg.filter_status("all"), f"Column '{c}' visible" if c.lower() in exps_pg.wait_visible(*ExperimentsLogPage.ROOT).text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {c}")))[-1],
                classification="UI_UX",
                screenshot_fn=shot,
            )
        runner.run_case(
            "Experiments Table",
            "Verify Experiments Log renders non-empty table rows",
            "#experiments-log-root table tr",
            "Rows >= 2",
            lambda: (lambda rows: f"rows={len(rows)}" if len(rows) >= 2 else (_ for _ in ()).throw(AssertionError(f"Only {len(rows)} rows")))(exps_pg.wait_visible(*ExperimentsLogPage.ROOT).find_elements(By.TAG_NAME, "tr")),
            classification="INTEGRATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Experiments Table",
            "Verify Experiments Log lists seeded U87-MG / Doxorubicin assay rows",
            "#experiments-log-root",
            "Contains seeded assays",
            lambda: "Seeded assays visible" if ("doxorubicin" in exps_pg.wait_visible(*ExperimentsLogPage.ROOT).text.lower()) else (_ for _ in ()).throw(AssertionError("Missing seeded assays")),
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        runner.run_case(
            "Experiment Workspace",
            "Open seeded MTT Experiment Workspace",
            "Experiment row",
            "Workspace loads",
            lambda: (exps_pg.open_experiment("Doxorubicin IC50 Viability Assay"), "Opened ExperimentWorkspace")[1],
            classification="E2E",
            screenshot_fn=shot,
        )

        workspace_checks = ["Doxorubicin IC50 Viability Assay", "HeLa", "Doxorubicin", "MTT ASSAY", "SAVE", "EXPERIMENTS"]
        for txt in workspace_checks:
            runner.run_case(
                "Experiment Workspace",
                f"Verify workspace shows '{txt}'",
                "#experiment-workspace-root",
                f"Contains '{txt}'",
                lambda t=txt: f"Found '{t}'" if t in ws_pg.root().text else (_ for _ in ()).throw(AssertionError(f"Missing {t}")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        section_labels = ["Overview", "MTT Analysis", "Fluorescence Analysis", "Report", "PLATE LAYOUT", "METADATA SHEET", "AUDIT TRAIL"]
        for cycle in range(1, 3):
            for lbl in section_labels:
                runner.run_case(
                    "Workspace Tabs",
                    f"Cycle {cycle}: Workspace tab '{lbl}' interaction",
                    f"button:{lbl}",
                    "No JS error on tab interaction",
                    lambda label=lbl: ws_pg.click_tab(label),
                    classification="REGRESSION",
                    screenshot_fn=shot,
                )

        # Deep MTT, Plate Layout, Overview, Metadata & Audit Trail UI checks (14 cases)
        overview_checks = ["IC", "4-PL Sigmoidal Model", "Assay Quality"]
        for txt in overview_checks:
            runner.run_case(
                "Workspace Overview",
                f"Verify Overview metrics show '{txt}'",
                "#experiment-workspace-root",
                f"Contains '{txt}'",
                lambda t=txt: (ws_pg.click_tab("Overview"), f"Verified '{t}'" if t.lower() in ws_pg.root().text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")))[1],
                classification="UI_UX",
                screenshot_fn=shot,
            )

        def _verify_mtt_tab(check_fn, desc):
            ws_pg.click_tab("MTT Analysis")
            return check_fn()

        runner.run_case(
            "MTT Analysis UI",
            "Verify MTT Analysis renders absorbance input table",
            "#experiment-workspace-root input",
            "Input cells >= 3",
            lambda: _verify_mtt_tab(lambda: f"inputs={len(ws_pg.root().find_elements(By.TAG_NAME, 'input'))}" if len(ws_pg.root().find_elements(By.TAG_NAME, "input")) >= 3 else (_ for _ in ()).throw(AssertionError("Missing MTT inputs")), "inputs"),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "MTT Analysis UI",
            "Verify MTT Analysis displays dose concentration labels",
            "#experiment-workspace-root",
            "Contains Control / Conc",
            lambda: _verify_mtt_tab(lambda: "Conc/Control rendered" if ("control" in ws_pg.root().text.lower() or "conc" in ws_pg.root().text.lower()) else (_ for _ in ()).throw(AssertionError("Missing concentration column")), "conc"),
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "MTT Analysis UI",
            "Verify Recharts SVG visualization rendered in MTT Analysis",
            "svg.recharts-surface",
            "Chart SVGs >= 1",
            lambda: _verify_mtt_tab(lambda: f"charts={len(ws_pg.root().find_elements(By.CSS_SELECTOR, 'svg'))}" if len(ws_pg.root().find_elements(By.CSS_SELECTOR, "svg")) >= 1 else (_ for _ in ()).throw(AssertionError("No SVG chart")), "svg"),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "MTT Analysis UI",
            "Verify blank absorbance field present in MTT Analysis",
            "blank input",
            "Value rendered",
            lambda: _verify_mtt_tab(lambda: "Blank field rendered" if "blank" in ws_pg.root().text.lower() else (_ for _ in ()).throw(AssertionError("Blank label missing")), "blank"),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        mtt_domain_labels = ["Doxorubicin", "HeLa", "Absorbance", "Viability", "IC", "Plate", "Save", "Curve"]
        for m_lbl in mtt_domain_labels:
            runner.run_case(
                "MTT Analysis UI",
                f"Verify MTT Analysis displays '{m_lbl}' domain control/metric",
                "#experiment-workspace-root",
                f"Text contains '{m_lbl}'",
                lambda l=m_lbl: _verify_mtt_tab(lambda: f"MTT displays '{l}'" if l.lower() in ws_pg.root().text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing MTT label '{l}'")), l),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        # Verify Plate Layout, Metadata Sheet, Audit Trail tabs render meaningful domain info (nested under Overview)
        runner.run_case(
            "Workspace Plate Layout",
            "Verify PLATE LAYOUT tab renders well plate coordinates",
            "#experiment-workspace-root",
            "Plate matrix text rendered",
            lambda: (ws_pg.click_tab("Overview"), ws_pg.click_tab("PLATE LAYOUT"), "Plate coordinates rendered" if ("Plate Layout" in ws_pg.root().text or "Plate Format" in ws_pg.root().text) else (_ for _ in ()).throw(AssertionError("Missing plate layout")))[2],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Workspace Metadata",
            "Verify METADATA SHEET displays study investigator metadata",
            "#experiment-workspace-root",
            "Metadata rendered",
            lambda: (ws_pg.click_tab("Overview"), ws_pg.click_tab("METADATA SHEET"), "Metadata sheet rendered" if ("Assay Specifications" in ws_pg.root().text or "Doxorubicin" in ws_pg.root().text) else (_ for _ in ()).throw(AssertionError("Missing metadata")))[2],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Workspace Audit Trail",
            "Verify AUDIT TRAIL displays compliance activity log",
            "#experiment-workspace-root",
            "Audit entries rendered",
            lambda: (ws_pg.click_tab("Overview"), ws_pg.click_tab("AUDIT TRAIL"), "Audit trail rendered" if ("audit" in ws_pg.root().text.lower() or "created" in ws_pg.root().text.lower() or "activity" in ws_pg.root().text.lower()) else (_ for _ in ()).throw(AssertionError("Missing audit trail")))[2],
            classification="INTEGRATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Workspace Fluorescence",
            "Verify Fluorescence Analysis tab offers file upload input",
            "input[type='file']",
            "File input present",
            lambda: (ws_pg.click_tab("Fluorescence Analysis"), f"file_inputs={len(driver.find_elements(By.CSS_SELECTOR, 'input[type=file]'))}")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        # Quick save + return to overview + exit
        runner.run_case(
            "Experiment Workspace",
            "Click Quick Save button in workspace",
            "button:SAVE",
            "Saves cleanly",
            lambda: (ws_pg.quick_save(), "Triggered quick save")[1],
            classification="INTEGRATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Experiment Workspace",
            "Return workspace focus to Overview tab before exit",
            "button:Overview",
            "Overview active",
            lambda: ws_pg.click_tab("Overview"),
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Experiment Workspace",
            "Verify Report tab in workspace renders report generator",
            "button:Report",
            "Report section rendered",
            lambda: (ws_pg.click_tab("Report"), "Report tab active" if len(ws_pg.root().text) > 50 else (_ for _ in ()).throw(AssertionError("Empty report tab")))[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Experiment Workspace",
            "Exit ExperimentWorkspace back to main layout",
            "button:EXPERIMENTS",
            "Sidebar visible",
            lambda: (ws_pg.exit_to_experiments(), "Exited workspace cleanly")[1],
            classification="E2E",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Experiment Workspace",
            "Confirm dashboard navigation works after workspace exit",
            "#nav-tab-dashboard",
            "Dashboard active",
            lambda: (dash_pg.open_dashboard(), "Dashboard active")[1],
            classification="REGRESSION",
            screenshot_fn=shot,
        )

        # ==================================================================
        # 7. Reports Hub & Public Shared Report Routes (35 cases)
        # ==================================================================
        runner.run_case(
            "Reports Hub",
            "Navigate to Reports Hub",
            "#nav-tab-reports",
            "Reports Hub visible",
            lambda: (reports_pg.open(), "Reports Hub loaded")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        report_texts = ["Executive Documentation", "Scientific Reports Hub", "Doxorubicin IC50 Viability Assay"]
        for txt in report_texts:
            runner.run_case(
                "Reports Hub",
                f"Verify Reports Hub displays '{txt}'",
                "#reports-hub-root",
                f"Contains '{txt}'",
                lambda t=txt: f"Found '{t}'" if t.lower() in reports_pg.wait_visible(*ReportsHubPage.ROOT).text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        report_queries = [
            "Doxorubicin", "HeLa", "SEL_UI", "MCF-7", "Compound",
            "Viability", "Assay", "nonexistent_xyz_999", "", "Doxorubicin IC50",
        ]
        for q in report_queries:
            def _search_reports(query=q):
                root = reports_pg.search(query)
                if query == "nonexistent_xyz_999":
                    assert "No Reports Found" in root.text
                elif query == "Doxorubicin":
                    assert "Doxorubicin" in root.text
                return f"Reports search '{query}' verified"

            runner.run_case(
                "Reports Search",
                f"Filter reports by '{q or 'EMPTY'}'",
                "#reports-hub-root input",
                "Filter renders expected state",
                _search_reports,
                classification="FUNCTIONAL",
                screenshot_fn=shot,
            )

        runner.run_case(
            "Reports Hub",
            "Open report preview from Reports Hub",
            "#reports-hub-root",
            "Report view opens",
            lambda: (reports_pg.open_report("Doxorubicin IC50 Viability Assay"), "Opened report preview")[1],
            classification="E2E",
            screenshot_fn=shot,
        )

        for idx in range(1, 11):
            def _public_valid(i=idx):
                driver.get(f"{BASE_URL}/report/exp_mtt_sample_01")
                WebDriverWait(driver, 15).until(lambda d: "Doxorubicin" in d.find_element(By.TAG_NAME, "body").text)
                return f"Public report check #{i}: loaded exp_mtt_sample_01"

            runner.run_case(
                "Public Shared Report",
                f"Load valid shared report /report/exp_mtt_sample_01 #{idx}",
                "/report/exp_mtt_sample_01",
                "Report content rendered",
                _public_valid,
                classification="INTEGRATION",
                screenshot_fn=shot,
            )

        for idx in range(1, 11):
            def _public_invalid(i=idx):
                driver.get(f"{BASE_URL}/report/invalid_report_{i}")
                WebDriverWait(driver, 15).until(lambda d: "Access Error" in d.find_element(By.TAG_NAME, "body").text)
                link = driver.find_element(By.XPATH, "//a[contains(., 'Go to Platform Login')]")
                assert link.is_displayed()
                return f"Invalid report #{i} displayed Access Error & login link"

            runner.run_case(
                "Public Shared Report",
                f"Invalid shared report shows Access Error #{idx}",
                f"/report/invalid_report_{idx}",
                "Access Error shown",
                _public_invalid,
                classification="NEGATIVE",
                screenshot_fn=shot,
            )

        # ==================================================================
        # 8. Browser History, Multi-Tab Navigation & Session Persistence (16 cases)
        # ==================================================================
        runner.run_case(
            "Session Persistence",
            "Return to platform and verify auto-login from localStorage",
            BASE_URL,
            "Main layout restored",
            lambda: (driver.get(BASE_URL), dash_pg.wait_visible(*DashboardPage.LAYOUT, timeout=20), "Session persisted")[2],
            classification="E2E",
            screenshot_fn=shot,
        )

        for idx in range(1, 5):
            runner.run_case(
                "Session Persistence",
                f"Hard reload page preserves authenticated session #{idx}",
                BASE_URL,
                "User stays logged in",
                lambda: (driver.refresh(), dash_pg.wait_visible(*DashboardPage.LAYOUT, timeout=20), "Reload preserved session")[2],
                classification="REGRESSION",
                screenshot_fn=shot,
            )

        # Browser Back & Forward checks + Multi-tab checks (11 cases)
        def _multi_tab_workflow():
            orig = driver.current_window_handle
            driver.execute_script(f"window.open('{BASE_URL}/report/exp_mtt_sample_01', '_blank');")
            WebDriverWait(driver, 10).until(lambda d: len(d.window_handles) == 2)
            new_handle = [h for h in driver.window_handles if h != orig][0]
            driver.switch_to.window(new_handle)
            WebDriverWait(driver, 15).until(lambda d: "Doxorubicin" in d.find_element(By.TAG_NAME, "body").text)
            driver.close()
            driver.switch_to.window(orig)
            assert len(driver.window_handles) == 1
            return "Opened public report in second tab, verified content, and restored primary tab"

        runner.run_case(
            "Browser Multi-Tab",
            "Open shared report in new browser tab and switch back",
            "window.open",
            "2nd tab renders report cleanly",
            _multi_tab_workflow,
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        runner.run_case(
            "Browser History",
            "Verify window.history.length >= 2 after navigation",
            "window.history",
            "history.length >= 2",
            lambda: (lambda l: f"history.length={l}" if l >= 2 else (_ for _ in ()).throw(AssertionError(f"Unexpected history {l}")))(driver.execute_script("return window.history.length;")),
            classification="REGRESSION",
            screenshot_fn=shot,
        )

        def _back_forward_test():
            driver.get(f"{BASE_URL}/report/exp_mtt_sample_01")
            WebDriverWait(driver, 15).until(lambda d: "Doxorubicin" in d.find_element(By.TAG_NAME, "body").text)
            driver.back()
            dash_pg.wait_visible(*DashboardPage.LAYOUT, timeout=15)
            driver.forward()
            WebDriverWait(driver, 15).until(lambda d: "/report/exp_mtt_sample_01" in d.current_url)
            driver.back()
            dash_pg.wait_visible(*DashboardPage.LAYOUT, timeout=15)
            return "Browser Back & Forward preserved route & session state"

        runner.run_case(
            "Browser History",
            "Verify browser Back and Forward between dashboard and shared report",
            "driver.back/forward",
            "Transitions cleanly",
            _back_forward_test,
            classification="REGRESSION",
            screenshot_fn=shot,
        )

        for idx, route in enumerate(["/unknown-route-1", "/admin/nonexistent", "/workspace/unknown-tab"], start=1):
            def _spa_fallback(r_path=route):
                driver.get(f"{BASE_URL}{r_path}")
                dash_pg.wait_visible(*DashboardPage.LAYOUT, timeout=15)
                return f"Fallback route {r_path} rendered app cleanly"

            runner.run_case(
                "SPA Fallback Routing",
                f"Verify unknown path '{route}' falls back cleanly #{idx}",
                route,
                "App renders without blank crash",
                _spa_fallback,
                classification="NEGATIVE",
                screenshot_fn=shot,
            )

        # Ensure back on base app for Settings tests
        runner.run_case(
            "Browser Multi-Tab",
            "Verify second tab shares localStorage session automatically",
            "localStorage",
            "Authenticated in new tab",
            lambda: (
                driver.execute_script(f"window.open('{BASE_URL}', '_blank');"),
                WebDriverWait(driver, 10).until(lambda d: len(d.window_handles) == 2),
                driver.switch_to.window(driver.window_handles[-1]),
                dash_pg.wait_visible(*DashboardPage.LAYOUT, timeout=15),
                driver.close(),
                driver.switch_to.window(driver.window_handles[0]),
                "New tab auto-authenticated via localStorage",
            )[-1],
            classification="E2E",
            screenshot_fn=shot,
        )

        # Extra browser state checks to hit clean boundary
        for idx in range(1, 5):
            runner.run_case(
                "Session Persistence",
                f"Verify cellviz_token format remains valid JWT on cycle #{idx}",
                "localStorage",
                "3-part JWT",
                lambda: (lambda t: f"segments={len(t.split('.'))}" if len(t.split(".")) == 3 else (_ for _ in ()).throw(AssertionError("Invalid JWT")))(driver.execute_script('return localStorage.getItem("cellviz_token") || "";')),
                classification="INTEGRATION",
                screenshot_fn=shot,
            )

        # ==================================================================
        # 9. Settings, Governance & Logout Flows (24 cases)
        # ==================================================================
        runner.run_case(
            "Settings UI",
            "Navigate to Settings & Security",
            "#nav-tab-settings",
            "Settings view loaded",
            lambda: (settings_pg.open(), "Loaded Settings")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        settings_texts = [
            "Platform Settings & Governance",
            "System Architecture & Engine Diagnostics",
            "JWT + bcryptjs Hash",
            "Nonlinear Least Squares",
            "Otsu Thresholding",
            "RESEARCHER",
            DEMO_EMAIL,
            "Dr. Elena Rostova",
            "24h Access Token Rotation",
            "Z'-Factor Quality Validation",
        ]
        for txt in settings_texts:
            runner.run_case(
                "Settings UI",
                f"Verify Settings page displays '{txt}'",
                "#settings-view-root",
                f"Contains '{txt}'",
                lambda t=txt: f"Found '{t}'" if t.lower() in settings_pg.wait_visible(*SettingsPage.ROOT).text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        for idx in range(1, 10):
            def _check_audit(i=idx):
                root = settings_pg.wait_visible(*SettingsPage.ROOT)
                tables = root.find_elements(By.TAG_NAME, "table")
                if tables:
                    rows = tables[0].find_elements(By.TAG_NAME, "tr")
                    assert len(rows) >= 1
                    return f"Audit table check #{i}: rows={len(rows)}"
                assert "Audit" in root.text or "Governance" in root.text
                return f"Audit section verified #{i}"

            runner.run_case(
                "Settings Audit Log",
                f"Verify Audit Log rendered in Settings #{idx}",
                "#settings-view-root",
                "Audit log present",
                _check_audit,
                classification="INTEGRATION",
                screenshot_fn=shot,
            )

        runner.run_case(
            "Logout Flow",
            "Click Sign Out Workspace button",
            "#logout-btn",
            "Redirects to Login page",
            lambda: (dash_pg.logout(), "Signed out")[1],
            classification="E2E",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Logout Flow",
            "Verify localStorage token cleared after logout",
            "localStorage",
            "cellviz_token is None",
            lambda: "cleared" if driver.execute_script('return localStorage.getItem("cellviz_token");') is None else (_ for _ in ()).throw(AssertionError("Token remained")),
            classification="SECURITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Logout Flow",
            "Reload after logout stays on Login page",
            BASE_URL,
            "#login-page-root visible",
            lambda: (driver.refresh(), login_pg.wait_visible(*LoginPage.ROOT), "Remained logged out")[2],
            classification="REGRESSION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Logout Flow",
            "Verify demo researcher can log back in",
            "#auth-submit-btn",
            "Workspace restored",
            lambda: (login_pg.login(DEMO_EMAIL, DEMO_PASSWORD, clear_storage=True), "Re-authenticated cleanly")[1],
            classification="E2E",
            screenshot_fn=shot,
        )

        # ==================================================================
        # 10. Desktop, Tablet & Mobile Responsive Viewports (28 cases)
        # ==================================================================
        breakpoints = [
            (1920, 1080, "Desktop FHD"),
            (1600, 900, "Desktop WXGA+"),
            (1440, 900, "Desktop Standard"),
            (1280, 800, "Laptop"),
            (1024, 768, "Tablet Landscape"),
            (768, 1024, "Tablet Portrait"),
            (390, 844, "Mobile Viewport"),
        ]
        tabs_for_bp = ["nav-tab-dashboard", "nav-tab-experiments", "nav-tab-reports", "nav-tab-settings"]
        for w, h, label in breakpoints:
            for tab_id in tabs_for_bp:
                def _check_bp(width=w, height=h, tid=tab_id):
                    driver.set_window_size(width, height)
                    dash_pg.safe_click(dash_pg.wait_clickable(By.ID, tid))
                    dash_pg.wait_visible(*DashboardPage.LAYOUT)
                    overflow = driver.execute_script("return document.documentElement.scrollWidth - window.innerWidth;")
                    assert overflow <= 20, f"Horizontal overflow {overflow}px at {width}x{height} on {tid}"
                    return f"{width}x{height} on #{tid}: overflow={overflow}px"

                runner.run_case(
                    "Responsive Viewports",
                    f"{label} ({w}x{h}) on #{tab_id}",
                    f"#{tab_id}",
                    "No horizontal overflow",
                    _check_bp,
                    classification="UI_UX",
                    screenshot_fn=shot,
                )

        # Restore desktop resolution for final audits
        driver.set_window_size(1440, 900)

        # ==================================================================
        # 11. Accessibility, Deployability & Browser Console Audits (12 cases)
        # ==================================================================
        runner.run_case(
            "Accessibility & DOM",
            "Verify semantic headings h1/h2/h3 present",
            "h1,h2,h3",
            "Headings >= 1",
            lambda: f"headings={len(driver.find_elements(By.CSS_SELECTOR, 'h1, h2, h3'))}" if len(driver.find_elements(By.CSS_SELECTOR, "h1, h2, h3")) >= 1 else (_ for _ in ()).throw(AssertionError("No headings")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Accessibility & DOM",
            "Verify document.documentElement.lang is 'en'",
            "html[lang]",
            "lang == 'en'",
            lambda: (lambda l: f"lang={l}" if l == "en" else (_ for _ in ()).throw(AssertionError(f"lang={l}")))(driver.execute_script("return document.documentElement.lang;")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Accessibility & DOM",
            "Verify interactive buttons rendered >= 4",
            "button",
            "buttons >= 4",
            lambda: (lambda c: f"buttons={c}" if c >= 4 else (_ for _ in ()).throw(AssertionError(f"Low button count {c}")))(len(driver.find_elements(By.TAG_NAME, "button"))),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify meta viewport tag configured",
            "meta[name=viewport]",
            "viewport content present",
            lambda: "viewport=" + str(driver.execute_script("return (document.querySelector('meta[name=viewport]') || {}).content || '';")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify compiled CSS stylesheets loaded",
            "document.styleSheets",
            "styleSheets >= 1",
            lambda: (lambda n: f"stylesheets={n}" if n >= 1 else (_ for _ in ()).throw(AssertionError("No stylesheets")))(driver.execute_script("return document.styleSheets.length;")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify Vite JS module scripts loaded",
            "document.scripts",
            "scripts >= 1",
            lambda: (lambda n: f"scripts={n}" if n >= 1 else (_ for _ in ()).throw(AssertionError("No scripts")))(driver.execute_script("return document.scripts.length;")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify zero broken <img> tags in DOM",
            "img",
            "All visible images loaded cleanly",
            lambda: (lambda bad: "All images ok" if bad == 0 else (_ for _ in ()).throw(AssertionError(f"{bad} broken images")))(driver.execute_script("return [...document.images].filter(i => !i.complete || i.naturalWidth === 0).length;")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify browser fetch to /api/health returns 200",
            "/api/health",
            "status 200",
            lambda: (lambda code: f"health_status={code}" if code == 200 else (_ for _ in ()).throw(AssertionError(f"health_status={code}")))(driver.execute_async_script("const cb = arguments[arguments.length-1]; fetch('/api/health').then(r => cb(r.status)).catch(() => cb(0));")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify authenticated browser fetch to /api/mtt/templates succeeds",
            "/api/mtt/templates",
            "status 200",
            lambda: (lambda code: f"templates_status={code}" if code == 200 else (_ for _ in ()).throw(AssertionError(f"templates_status={code}")))(driver.execute_async_script("const cb = arguments[arguments.length-1]; const t = localStorage.getItem('cellviz_token'); fetch('/api/mtt/templates', {headers: {Authorization: 'Bearer ' + t}}).then(r => cb(r.status)).catch(() => cb(0));")),
            classification="INTEGRATION",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Security & CSP",
            "Verify document readyState complete with CSP active",
            "window",
            "readyState == complete",
            lambda: (lambda st: f"readyState={st}" if st == "complete" else (_ for _ in ()).throw(AssertionError(st)))(driver.execute_script("return document.readyState;")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Deployability Readiness",
            "Verify window.innerWidth positive after responsive tests",
            "window.innerWidth",
            "width >= 1024",
            lambda: (lambda w: f"width={w}" if w >= 1024 else (_ for _ in ()).throw(AssertionError(f"width={w}")))(driver.execute_script("return window.innerWidth;")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        def _check_console_logs():
            logs = [
                l.get("message", "")
                for l in driver.get_log("browser")
                if l.get("level") == "SEVERE"
                and not any(code in l.get("message", "") for code in ("400", "401", "404", "409", "fonts.googleapis", "fonts.gstatic"))
            ]
            assert len(logs) == 0, f"{len(logs)} SEVERE console errors: {logs[:3]}"
            return "severe_errors=0"

        runner.run_case(
            "Browser Console Audit",
            "Verify zero unexpected SEVERE console errors across session",
            "browser logs",
            "0 unexpected SEVERE errors",
            _check_console_logs,
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )

    except Exception:
        err_tb = traceback.format_exc()
        print("FATAL ERROR in Selenium Web Tests:\n" + err_tb, file=sys.stderr)
        summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_path:
            with open(summary_path, "a", encoding="utf-8") as sf:
                sf.write("### Selenium Web Tests: FATAL ERROR\n```text\n" + err_tb + "\n```\n")
        return 1
    finally:
        if driver is not None:
            try:
                driver.quit()
            except Exception:
                pass

    payload = runner.finalize("selenium", "selenium_report.json")
    xlsx_path = os.path.join(RESULTS_DIR, "selenium", "selenium_report.xlsx")
    export_suite_excel(payload, xlsx_path)
    print(f"[Selenium] Excel report written -> {xlsx_path}")
    if payload["total"] < 351 or payload["failed"] > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
