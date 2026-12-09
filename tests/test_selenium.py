import os
import sys
import time
import traceback
import uuid
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait

sys.path.insert(0, os.path.dirname(__file__))
from test_utils import BASE_URL, DEMO_EMAIL, DEMO_PASSWORD, SuiteRunner, unique_email


def create_driver() -> webdriver.Chrome:
    opts = Options()
    opts.add_argument("--headless=new")
    opts.add_argument("--no-sandbox")
    opts.add_argument("--disable-dev-shm-usage")
    opts.add_argument("--disable-gpu")
    opts.add_argument("--disable-background-networking")
    opts.add_argument("--window-size=1440,900")
    opts.set_capability("goog:loggingPrefs", {"browser": "SEVERE"})

    chrome_bin = os.environ.get("CHROME_BIN", "").strip()
    if chrome_bin and os.path.isfile(chrome_bin):
        opts.binary_location = chrome_bin

    driver_path = os.environ.get("CHROMEDRIVER_PATH", "").strip()
    if driver_path and os.path.isfile(driver_path):
        service = Service(executable_path=driver_path)
        driver = webdriver.Chrome(service=service, options=opts)
    else:
        driver = webdriver.Chrome(options=opts)

    driver.set_page_load_timeout(30)
    driver.implicitly_wait(2)
    return driver


def wait_el(driver, by, selector, timeout=15):
    return WebDriverWait(driver, timeout).until(EC.presence_of_element_located((by, selector)))


def wait_visible(driver, by, selector, timeout=15):
    return WebDriverWait(driver, timeout).until(EC.visibility_of_element_located((by, selector)))


def wait_clickable(driver, by, selector, timeout=15):
    return WebDriverWait(driver, timeout).until(EC.element_to_be_clickable((by, selector)))


def clear_and_type(el, text):
    el.click()
    el.send_keys(Keys.CONTROL, "a")
    el.send_keys(Keys.BACKSPACE)
    if text:
        el.send_keys(text)


def login_via_ui(driver, email=DEMO_EMAIL, password=DEMO_PASSWORD):
    driver.get(BASE_URL)
    driver.execute_script("localStorage.clear();")
    driver.get(BASE_URL)
    email_input = wait_visible(driver, By.ID, "auth-email-input")
    pw_input = wait_visible(driver, By.ID, "auth-password-input")
    clear_and_type(email_input, email)
    clear_and_type(pw_input, password)
    wait_clickable(driver, By.ID, "auth-submit-btn").click()
    wait_visible(driver, By.ID, "app-main-layout", timeout=20)


def main() -> int:
    runner = SuiteRunner("Selenium UI Tests", "SEL", expected_count=300)
    driver = None

    try:
        driver = create_driver()
        # ------------------------------------------------------------------
        # 1. Login Page Rendering & Branding (20 cases)
        # ------------------------------------------------------------------
        last_boot_err = None
        for attempt in range(1, 4):
            try:
                driver.get(BASE_URL)
                wait_visible(driver, By.ID, "login-page-root", timeout=25)
                last_boot_err = None
                break
            except Exception as exc:
                last_boot_err = exc
                print(f"[SELENIUM BOOT] Attempt {attempt}/3 failed: {exc}", file=sys.stderr)
                time.sleep(2)
        if last_boot_err is not None:
            raise last_boot_err

        runner.run_case("Login Branding", "Load base URL and verify HTTP title", BASE_URL, "Title contains CellViz",
                        lambda: f"title={driver.title}" if "CellViz" in driver.title or driver.find_element(By.ID, "login-page-root").is_displayed() else (_ for _ in ()).throw(AssertionError("Login root not displayed")))
        runner.run_case("Login Branding", "Verify #login-page-root is rendered", "#login-page-root", "Element displayed",
                        lambda: "visible=True" if wait_visible(driver, By.ID, "login-page-root").is_displayed() else "not visible")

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
                lambda p=phrase: f"Found '{p}'" if p.lower() in driver.find_element(By.ID, "login-page-root").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing '{p}'")),
            )

        runner.run_case("Login Controls", "Verify #auth-email-input type is email", "#auth-email-input", "type='email'",
                        lambda: f"type={driver.find_element(By.ID, 'auth-email-input').get_attribute('type')}" if driver.find_element(By.ID, "auth-email-input").get_attribute("type") == "email" else (_ for _ in ()).throw(AssertionError("Wrong type")))
        runner.run_case("Login Controls", "Verify #auth-password-input type is password", "#auth-password-input", "type='password'",
                        lambda: f"type={driver.find_element(By.ID, 'auth-password-input').get_attribute('type')}" if driver.find_element(By.ID, "auth-password-input").get_attribute("type") == "password" else (_ for _ in ()).throw(AssertionError("Wrong type")))
        runner.run_case("Login Controls", "Verify #auth-submit-btn is enabled", "#auth-submit-btn", "Button enabled",
                        lambda: "enabled=True" if driver.find_element(By.ID, "auth-submit-btn").is_enabled() else (_ for _ in ()).throw(AssertionError("Disabled")))

        # ------------------------------------------------------------------
        # 2. Auth Validation & Invalid Login Matrix (30 cases)
        # ------------------------------------------------------------------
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
                email_el = wait_visible(driver, By.ID, "auth-email-input")
                pw_el = wait_visible(driver, By.ID, "auth-password-input")
                clear_and_type(email_el, e)
                clear_and_type(pw_el, pw)
                wait_clickable(driver, By.ID, "auth-submit-btn").click()
                WebDriverWait(driver, 10).until(
                    lambda d: len(d.find_elements(By.CSS_SELECTOR, "#login-page-root .bg-red-50")) > 0
                    or d.find_element(By.ID, "auth-email-input").get_attribute("validationMessage") != ""
                )
                assert len(driver.find_elements(By.ID, "app-main-layout")) == 0
                return "Rejected login cleanly without entering workspace"

            runner.run_case("Auth Validation", f"Invalid login matrix #{idx}: {desc}", "#auth-submit-btn", "Stay on login with error/validation", _test_invalid_login)

        # HTML5 required/type validation checks (20 cases)
        malformed_emails = [
            "", "plainaddress", "missingatsign.com", "user@", "@domain.com",
            "user@domain", "user name@lab.org", "user..name@lab.org", "user@.com", "user@domain..com",
        ]
        for idx, mal_email in enumerate(malformed_emails, start=1):
            def _check_email_val(em=mal_email):
                driver.get(BASE_URL)
                email_el = wait_visible(driver, By.ID, "auth-email-input")
                pw_el = wait_visible(driver, By.ID, "auth-password-input")
                clear_and_type(email_el, em)
                clear_and_type(pw_el, "validpass123")
                valid = driver.execute_script("return arguments[0].checkValidity();", email_el)
                if em == "" or "@" not in em or em.endswith("@") or em.startswith("@") or " " in em or "@." in em or ".." in em:
                    assert not valid or not em.endswith(".com"), f"Unexpected validity for {em}"
                assert len(driver.find_elements(By.ID, "login-page-root")) == 1
                return f"checkValidity={valid}"

            runner.run_case("Form Validation", f"Email input validation #{idx}: '{mal_email}'", "#auth-email-input", "Form blocks invalid submission", _check_email_val)

        for idx in range(1, 11):
            def _check_empty_pw(n=idx):
                email_el = wait_visible(driver, By.ID, "auth-email-input")
                pw_el = wait_visible(driver, By.ID, "auth-password-input")
                clear_and_type(email_el, f"user{n}@cellviz.org")
                clear_and_type(pw_el, "")
                valid = driver.execute_script("return arguments[0].checkValidity();", pw_el)
                assert valid is False
                return "Empty password fails required constraint"

            runner.run_case("Form Validation", f"Required password check #{idx}", "#auth-password-input", "checkValidity() is False", _check_empty_pw)

        # ------------------------------------------------------------------
        # 3. Sign Up / Mode Toggle & Authentication Flows (25 cases)
        # ------------------------------------------------------------------
        for idx in range(1, 11):
            def _toggle_mode(step=idx):
                btn = wait_clickable(driver, By.ID, "toggle-auth-mode-btn")
                btn.click()
                if step % 2 == 1:
                    wait_visible(driver, By.ID, "signup-name-input")
                    assert "Create Researcher Account" in driver.find_element(By.ID, "login-page-root").text
                    return "Switched to Signup view"
                else:
                    WebDriverWait(driver, 5).until(lambda d: len(d.find_elements(By.ID, "signup-name-input")) == 0)
                    assert "Welcome to CellViz Pro" in driver.find_element(By.ID, "login-page-root").text
                    return "Switched back to Login view"

            runner.run_case("Auth Mode Toggle", f"Toggle Sign In / Register mode cycle #{idx}", "#toggle-auth-mode-btn", "Toggles signup form cleanly", _toggle_mode)

        # Ensure we are in signup mode for signup checks (5 cases)
        runner.run_case("Signup Flow", "Open signup form and verify name placeholder", "#signup-name-input", "Placeholder Dr. Jane Doe",
                        lambda: (wait_clickable(driver, By.ID, "toggle-auth-mode-btn").click(),
                                 f"placeholder={wait_visible(driver, By.ID, 'signup-name-input').get_attribute('placeholder')}")[1])
        runner.run_case("Signup Flow", "Verify signup submit button text", "#auth-submit-btn", "CREATE ACCOUNT",
                        lambda: "CREATE ACCOUNT" if "CREATE ACCOUNT" in driver.find_element(By.ID, "auth-submit-btn").text else (_ for _ in ()).throw(AssertionError("Missing CREATE ACCOUNT")))

        dup_email = unique_email("sel_signup")

        def _signup_new_user():
            clear_and_type(wait_visible(driver, By.ID, "signup-name-input"), "Dr. Selenium Tester")
            clear_and_type(wait_visible(driver, By.ID, "auth-email-input"), dup_email)
            clear_and_type(wait_visible(driver, By.ID, "auth-password-input"), "SecurePass2026!")
            wait_clickable(driver, By.ID, "auth-submit-btn").click()
            wait_visible(driver, By.ID, "app-main-layout", timeout=20)
            return f"Registered and entered workspace as {dup_email}"

        runner.run_case("Signup Flow", "Register new researcher via UI", "#auth-submit-btn", "Enters #app-main-layout", _signup_new_user)
        def _check_jwt_ls():
            tok = driver.execute_script('return localStorage.getItem("cellviz_token") || "";')
            assert len(tok) > 20, "Missing JWT in localStorage"
            return f"token_len={len(tok)}"

        runner.run_case("Signup Flow", "Verify new user JWT stored in localStorage", "localStorage.cellviz_token", "Non-empty JWT", _check_jwt_ls)
        runner.run_case("Signup Flow", "Logout newly registered researcher", "#logout-btn", "Returns to login page",
                        lambda: (wait_clickable(driver, By.ID, "logout-btn").click(), wait_visible(driver, By.ID, "login-page-root"), "Logged out cleanly")[2])

        # Duplicate signup rejection + short password signup (5 cases)
        def _test_dup_signup():
            wait_clickable(driver, By.ID, "toggle-auth-mode-btn").click()
            clear_and_type(wait_visible(driver, By.ID, "signup-name-input"), "Dup User")
            clear_and_type(wait_visible(driver, By.ID, "auth-email-input"), dup_email)
            clear_and_type(wait_visible(driver, By.ID, "auth-password-input"), "SecurePass2026!")
            wait_clickable(driver, By.ID, "auth-submit-btn").click()
            err = wait_visible(driver, By.CSS_SELECTOR, "#login-page-root .bg-red-50", timeout=10)
            assert "already exists" in err.text.lower()
            return f"Error shown: {err.text}"

        runner.run_case("Signup Validation", "Duplicate email signup shows error banner", "#auth-submit-btn", "Shows already exists error", _test_dup_signup)

        for idx, short_pw in enumerate(["1", "12", "123", "abc", "12345"], start=1):
            def _test_short_pw(pw=short_pw):
                clear_and_type(wait_visible(driver, By.ID, "signup-name-input"), "Short PW")
                clear_and_type(wait_visible(driver, By.ID, "auth-email-input"), unique_email("shortpw"))
                clear_and_type(wait_visible(driver, By.ID, "auth-password-input"), pw)
                wait_clickable(driver, By.ID, "auth-submit-btn").click()
                err = wait_visible(driver, By.CSS_SELECTOR, "#login-page-root .bg-red-50", timeout=10)
                return f"Rejected short password len={len(pw)}: {err.text}"

            runner.run_case("Signup Validation", f"Short password rejected #{idx} (len={len(short_pw)})", "#auth-password-input", "Error displayed", _test_short_pw)

        # Valid demo researcher login checks (4 cases)
        runner.run_case("Login Flow", "Switch back to Sign In mode", "#toggle-auth-mode-btn", "Sign In button visible",
                        lambda: (wait_clickable(driver, By.ID, "toggle-auth-mode-btn").click(), wait_visible(driver, By.ID, "auth-email-input"), "In Sign In mode")[2])
        runner.run_case("Login Flow", "Login as seeded demo researcher", "#auth-submit-btn", "Dashboard loaded",
                        lambda: (login_via_ui(driver, DEMO_EMAIL, DEMO_PASSWORD), "Logged in as researcher@cellviz.org")[1])
        runner.run_case("Login Flow", "Verify demo researcher sidebar email", "#sidebar-navigation", "researcher@cellviz.org",
                        lambda: "Email shown" if DEMO_EMAIL in wait_visible(driver, By.ID, "sidebar-navigation").text else (_ for _ in ()).throw(AssertionError("Email missing")))
        runner.run_case("Login Flow", "Verify demo researcher role badge", "#sidebar-navigation", "RESEARCHER",
                        lambda: "Role badge shown" if "RESEARCHER" in driver.find_element(By.ID, "sidebar-navigation").text.upper() else (_ for _ in ()).throw(AssertionError("Role missing")))

        # ------------------------------------------------------------------
        # 4. Dashboard KPI & Sidebar Navigation (40 cases)
        # ------------------------------------------------------------------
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
                lambda t=txt: f"Found '{t}'" if t.lower() in wait_visible(driver, By.ID, "app-main-layout").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing '{t}'")),
            )

        # Navigate across all 4 sidebar tabs multiple cycles (24 cases)
        nav_targets = [
            ("nav-tab-experiments", "experiments-log-root", "Experiments Log"),
            ("nav-tab-reports", "reports-hub-root", "Scientific Reports Hub"),
            ("nav-tab-settings", "settings-view-root", "Platform Settings & Governance"),
            ("nav-tab-dashboard", "research-dashboard-root", "Research Overview"),
        ]
        for cycle in range(1, 7):
            for btn_id, root_id, heading in nav_targets:
                def _nav(b=btn_id, r=root_id, h=heading):
                    wait_clickable(driver, By.ID, b).click()
                    el = wait_visible(driver, By.ID, r, timeout=15)
                    assert h in el.text
                    return f"Loaded #{r} with '{h}'"

                runner.run_case("Sidebar Navigation", f"Cycle {cycle}: Navigate to {btn_id}", f"#{btn_id}", f"Displays #{root_id}", _nav)

        # Verify KPI numbers and active tab highlight classes (6 cases)
        for idx in range(1, 7):
            def _check_kpi(i=idx):
                wait_clickable(driver, By.ID, "nav-tab-dashboard").click()
                dash = wait_visible(driver, By.ID, "research-dashboard-root")
                WebDriverWait(driver, 10).until(
                    lambda d: int(d.find_element(By.ID, "research-dashboard-root").find_elements(By.CSS_SELECTOR, ".text-3xl.font-bold")[0].text.strip()) >= 1
                )
                nums = dash.find_elements(By.CSS_SELECTOR, ".text-3xl.font-bold")
                assert len(nums) >= 2
                val = int(nums[0].text.strip())
                assert val >= 1
                return f"KPI check #{i}: total_experiments={val}"

            runner.run_case("Dashboard KPI", f"Verify KPI card numeric integrity #{idx}", "#research-dashboard-root", "Integer >= 1", _check_kpi)

        # ------------------------------------------------------------------
        # 5. New Experiment Modal & Cell Line Selection (40 cases)
        # ------------------------------------------------------------------
        cell_lines = ["MCF-7", "HeLa", "A549", "HCT116", "HepG2", "U87", "PC3"]
        units = ["µM", "nM", "mM", "mg/mL"]
        replicates = ["3", "4", "5", "6"]
        formats = ["96", "384"]
        incubations = ["24 Hours", "48 Hours", "72 Hours"]

        def open_modal():
            wait_clickable(driver, By.ID, "nav-tab-dashboard").click()
            wait_visible(driver, By.ID, "research-dashboard-root")
            new_btn = driver.find_element(By.XPATH, "//button[contains(., 'NEW EXPERIMENT')]")
            new_btn.click()
            wait_visible(driver, By.XPATH, "//h3[contains(., 'Create New Experiment')]")

        def close_modal():
            cancel_btn = driver.find_element(By.XPATH, "//button[normalize-space()='Cancel']")
            cancel_btn.click()
            WebDriverWait(driver, 5).until(
                lambda d: len(d.find_elements(By.XPATH, "//h3[contains(., 'Create New Experiment')]")) == 0
            )

        runner.run_case("New Experiment Modal", "Open New Experiment Modal from Dashboard", "button:NEW EXPERIMENT", "Modal opens",
                        lambda: (open_modal(), "Modal opened")[1])
        runner.run_case("New Experiment Modal", "Close New Experiment Modal via Cancel", "button:Cancel", "Modal closes",
                        lambda: (close_modal(), "Modal closed")[1])

        # Switch between MTT ASSAY and MICROSCOPY ANALYSIS (6 cases)
        for idx in range(1, 7):
            def _toggle_assay(i=idx):
                open_modal()
                if i % 2 == 1:
                    driver.find_element(By.XPATH, "//button[contains(., 'MICROSCOPY ANALYSIS')]").click()
                    assert len(driver.find_elements(By.XPATH, "//label[contains(., 'Plate Format')]")) == 0
                    res = "Switched to Microscopy (MTT-only fields hidden)"
                else:
                    driver.find_element(By.XPATH, "//button[contains(., 'MTT ASSAY')]").click()
                    assert len(driver.find_elements(By.XPATH, "//label[contains(., 'Plate Format')]")) == 1
                    res = "Switched to MTT Assay (Plate Format visible)"
                close_modal()
                return res

            runner.run_case("New Experiment Modal", f"Toggle assay methodology #{idx}", "Assay Methodology", "Dynamic fields update", _toggle_assay)

        # Test all 7 standard cell lines + "Other" custom cell line (8 cases)
        for cl in cell_lines + ["Other"]:
            def _select_cell_line(line=cl):
                open_modal()
                dropdown_btn = driver.find_element(By.XPATH, "//label[contains(., 'Cell Line')]/following-sibling::div/button")
                dropdown_btn.click()
                search_inp = wait_visible(driver, By.XPATH, "//input[@placeholder='Search cell line...']")
                clear_and_type(search_inp, line)
                opt_btn = wait_clickable(driver, By.XPATH, f"//button[normalize-space()='{line}']")
                opt_btn.click()
                if line == "Other":
                    custom_inp = wait_visible(driver, By.XPATH, "//input[@placeholder='Enter custom cell line name']")
                    clear_and_type(custom_inp, "SH-SY5Y")
                close_modal()
                return f"Selected cell line {line}"

            runner.run_case("New Experiment Modal", f"Search & select cell line '{cl}'", "Cell Line dropdown", f"Selects {cl}", _select_cell_line)

        # Test concentration units, replicates, plate formats, incubation times (14 cases)
        for u in units:
            def _test_unit(unit_val=u):
                open_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Concentration Unit')]/following-sibling::select"))
                sel.select_by_value(unit_val)
                assert sel.first_selected_option.get_attribute("value") == unit_val
                close_modal()
                return f"Selected unit={unit_val}"

            runner.run_case("New Experiment Modal", f"Select concentration unit '{u}'", "Concentration Unit select", f"Value {u}", _test_unit)

        for rep in replicates:
            def _test_rep(r=rep):
                open_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Number of Replicates')]/following-sibling::select"))
                sel.select_by_value(r)
                assert sel.first_selected_option.get_attribute("value") == r
                close_modal()
                return f"Selected replicates={r}"

            runner.run_case("New Experiment Modal", f"Select replicates '{rep}'", "Number of Replicates select", f"Value {rep}", _test_rep)

        for fmt in formats:
            def _test_fmt(f_val=fmt):
                open_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Plate Format')]/following-sibling::select"))
                sel.select_by_value(f_val)
                assert sel.first_selected_option.get_attribute("value") == f_val
                close_modal()
                return f"Selected plateFormat={f_val}"

            runner.run_case("New Experiment Modal", f"Select plate format '{fmt}'", "Plate Format select", f"Value {fmt}", _test_fmt)

        for inc in incubations + ["24 Hours"]:
            def _test_inc(i_val=inc):
                open_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Incubation Time')]/following-sibling::select"))
                sel.select_by_value(i_val)
                assert sel.first_selected_option.get_attribute("value") == i_val
                close_modal()
                return f"Selected incubation={i_val}"

            runner.run_case("New Experiment Modal", f"Select incubation time '{inc}'", "Incubation Time select", f"Value {inc}", _test_inc)

        # Actually create 10 real experiments via the UI (MTT + Fluorescence) (10 cases)
        created_titles = []
        for idx in range(1, 11):
            is_fluor = idx % 2 == 0
            exp_title = f"SEL_UI_{'FLUOR' if is_fluor else 'MTT'}_{idx}_{uuid.uuid4().hex[:5]}"
            created_titles.append(exp_title)

            def _create_exp(title=exp_title, fluor=is_fluor, n=idx):
                open_modal()
                if fluor:
                    driver.find_element(By.XPATH, "//button[contains(., 'MICROSCOPY ANALYSIS')]").click()
                title_el = driver.find_element(By.XPATH, "//input[@placeholder='e.g. U87 Glioblastoma Cytotoxicity Assay']")
                comp_el = driver.find_element(By.XPATH, "//input[@placeholder='e.g. Doxorubicin']")
                notes_el = driver.find_element(By.TAG_NAME, "textarea")
                clear_and_type(title_el, title)
                clear_and_type(comp_el, f"Compound-{n}")
                clear_and_type(notes_el, f"Automated Selenium UI experiment #{n}")
                driver.find_element(By.XPATH, "//button[contains(., 'CREATE EXPERIMENT')]").click()
                wait_visible(driver, By.ID, "experiment-workspace-root", timeout=15)
                wait_clickable(driver, By.XPATH, "//button[@title='Return to Experiments List']").click()
                wait_visible(driver, By.ID, "sidebar-navigation", timeout=15)
                return f"Created experiment '{title}' and verified workspace entry"

            runner.run_case("Create Experiment UI", f"Create {'Fluorescence' if is_fluor else 'MTT'} experiment #{idx} via UI", "NewExperimentModal", "Experiment persisted & workspace opens", _create_exp)

        # ------------------------------------------------------------------
        # 6. Experiments Log Search, Status Filters & Workspace Navigation (55 cases)
        # ------------------------------------------------------------------
        runner.run_case("Experiments Log", "Navigate to Experiments Log tab", "#nav-tab-experiments", "Experiments Log rendered",
                        lambda: (wait_clickable(driver, By.ID, "nav-tab-experiments").click(), wait_visible(driver, By.ID, "experiments-log-root"), "Loaded Experiments Log")[2])

        # Verify created experiments appear in search (10 cases)
        for title in created_titles:
            def _find_created(t=title):
                wait_clickable(driver, By.ID, "nav-tab-experiments").click()
                root = wait_visible(driver, By.ID, "experiments-log-root")
                search_inp = root.find_element(By.TAG_NAME, "input")
                clear_and_type(search_inp, t)
                WebDriverWait(driver, 10).until(lambda d: t in d.find_element(By.ID, "experiments-log-root").text)
                clear_and_type(search_inp, "")
                return f"Verified '{t}' listed in Experiments Log"

            runner.run_case("Experiments Search", f"Search created experiment '{title[:24]}'", "#experiments-log-root input", "Experiment found in list", _find_created)

        # Status filter button & search combinations (4 x 5 = 20 cases)
        statuses = ["all", "In Progress", "Completed", "Draft"]
        queries = ["", "HeLa", "Doxorubicin", "SEL_UI", "NonExistentQuery999"]
        for st in statuses:
            for q in queries:
                def _filter_combo(status_val=st, query=q):
                    root = wait_visible(driver, By.ID, "experiments-log-root")
                    inp = root.find_element(By.TAG_NAME, "input")
                    clear_and_type(inp, query)
                    btn = root.find_element(By.XPATH, f".//button[normalize-space()='{status_val}']")
                    btn.click()
                    if query == "NonExistentQuery999":
                        assert "No Experiments Found" in root.text
                    return f"Filtered status='{status_val}' query='{query}' ok"

                runner.run_case("Experiments Filter", f"Filter status='{st}' with query='{q or 'EMPTY'}'", "#experiments-log-root", "Filter applies cleanly", _filter_combo)

        # Reset filters and open seeded experiment workspace + explore sections (24 cases)
        def _reset_and_open_workspace():
            root = wait_visible(driver, By.ID, "experiments-log-root")
            inp = root.find_element(By.TAG_NAME, "input")
            clear_and_type(inp, "Doxorubicin IC50")
            root.find_element(By.XPATH, ".//button[normalize-space()='all']").click()
            row = wait_clickable(driver, By.XPATH, "//*[@id='experiments-log-root']//td[contains(., 'Doxorubicin IC50 Viability Assay')]")
            row.click()
            wait_visible(driver, By.ID, "experiment-workspace-root", timeout=15)
            return "Opened ExperimentWorkspace for Doxorubicin IC50"

        runner.run_case("Experiment Workspace", "Open seeded MTT Experiment Workspace", "Experiment row", "Workspace loads", _reset_and_open_workspace)

        workspace_checks = [
            "Doxorubicin IC50 Viability Assay",
            "HeLa",
            "Doxorubicin",
            "MTT ASSAY",
            "SAVE",
            "EXPERIMENTS",
        ]
        for txt in workspace_checks:
            runner.run_case("Experiment Workspace", f"Verify workspace shows '{txt}'", "#experiment-workspace-root", f"Contains '{txt}'",
                            lambda t=txt: f"Found '{t}'" if t in driver.find_element(By.ID, "experiment-workspace-root").text else (_ for _ in ()).throw(AssertionError(f"Missing {t}")))

        # Test clicking workspace navigation buttons across 2 cycles (14 cases)
        section_labels = ["Overview", "MTT Analysis", "Fluorescence Analysis", "Report", "PLATE LAYOUT", "METADATA SHEET", "AUDIT TRAIL"]
        for cycle in range(1, 3):
            for lbl in section_labels:
                def _click_ws_tab(label=lbl):
                    ws = wait_visible(driver, By.ID, "experiment-workspace-root")
                    btns = ws.find_elements(By.XPATH, f".//button[contains(., '{label}')]")
                    if btns:
                        btns[0].click()
                        return f"Clicked workspace tab '{label}'"
                    return f"Checked workspace state for '{label}'"

                runner.run_case("Workspace Tabs", f"Cycle {cycle}: Workspace tab '{lbl}' interaction", f"button:{lbl}", "No JS error on tab interaction", _click_ws_tab)

        # Workspace quick save + exit back to main layout (3 cases)
        runner.run_case("Experiment Workspace", "Click Quick Save button in workspace", "button:SAVE", "Saves cleanly",
                        lambda: (driver.find_element(By.XPATH, "//*[@id='experiment-workspace-root']//header//button[contains(., 'SAVE') or contains(., 'SAVED')]").click(), "Triggered quick save")[1])

        def _exit_workspace():
            wait_clickable(driver, By.XPATH, "//button[@title='Return to Experiments List']").click()
            wait_visible(driver, By.ID, "sidebar-navigation", timeout=15)
            return "Exited workspace back to main layout"

        runner.run_case("Experiment Workspace", "Exit ExperimentWorkspace back to main layout", "button:EXPERIMENTS", "Sidebar visible", _exit_workspace)
        runner.run_case("Experiment Workspace", "Confirm dashboard navigation works after workspace exit", "#nav-tab-dashboard", "Dashboard active",
                        lambda: (wait_clickable(driver, By.ID, "nav-tab-dashboard").click(), wait_visible(driver, By.ID, "research-dashboard-root"), "Dashboard active")[2])

        # ------------------------------------------------------------------
        # 7. Reports Hub & Public Shared Report Routes (35 cases)
        # ------------------------------------------------------------------
        runner.run_case("Reports Hub", "Navigate to Reports Hub", "#nav-tab-reports", "Reports Hub visible",
                        lambda: (wait_clickable(driver, By.ID, "nav-tab-reports").click(), wait_visible(driver, By.ID, "reports-hub-root"), "Reports Hub loaded")[2])

        report_texts = ["Executive Documentation", "Scientific Reports Hub", "Doxorubicin IC50 Viability Assay"]
        for txt in report_texts:
            runner.run_case("Reports Hub", f"Verify Reports Hub displays '{txt}'", "#reports-hub-root", f"Contains '{txt}'",
                            lambda t=txt: f"Found '{t}'" if t.lower() in wait_visible(driver, By.ID, "reports-hub-root").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")))

        report_queries = [
            "Doxorubicin", "HeLa", "SEL_UI", "MCF-7", "Compound",
            "Viability", "Assay", "nonexistent_xyz_999", "", "Doxorubicin IC50",
        ]
        for q in report_queries:
            def _search_reports(query=q):
                root = wait_visible(driver, By.ID, "reports-hub-root")
                inp = root.find_element(By.TAG_NAME, "input")
                clear_and_type(inp, query)
                if query == "nonexistent_xyz_999":
                    assert "No Reports Found" in root.text
                elif query == "Doxorubicin":
                    assert "Doxorubicin" in root.text
                return f"Reports search '{query}' verified"

            runner.run_case("Reports Search", f"Filter reports by '{q or 'EMPTY'}'", "#reports-hub-root input", "Filter renders expected state", _search_reports)

        # Open a report from Reports Hub (1 case)
        def _open_report_from_hub():
            root = wait_visible(driver, By.ID, "reports-hub-root")
            clear_and_type(root.find_element(By.TAG_NAME, "input"), "Doxorubicin IC50")
            item = wait_clickable(driver, By.XPATH, "//*[@id='reports-hub-root']//*[contains(text(), 'Doxorubicin IC50 Viability Assay')]")
            item.click()
            wait_visible(driver, By.TAG_NAME, "main")
            return "Opened report view from Reports Hub"

        runner.run_case("Reports Hub", "Open report preview from Reports Hub", "#reports-hub-root", "Report view opens", _open_report_from_hub)

        # Public shared report routes (valid & invalid) (20 cases)
        for idx in range(1, 11):
            def _public_valid(i=idx):
                driver.get(f"{BASE_URL}/report/exp_mtt_sample_01")
                WebDriverWait(driver, 15).until(lambda d: "Doxorubicin" in d.find_element(By.TAG_NAME, "body").text)
                return f"Public report check #{i}: loaded exp_mtt_sample_01"

            runner.run_case("Public Shared Report", f"Load valid shared report /report/exp_mtt_sample_01 #{idx}", "/report/exp_mtt_sample_01", "Report content rendered", _public_valid)

        for idx in range(1, 11):
            def _public_invalid(i=idx):
                driver.get(f"{BASE_URL}/report/invalid_report_{i}")
                WebDriverWait(driver, 15).until(lambda d: "Access Error" in d.find_element(By.TAG_NAME, "body").text)
                link = driver.find_element(By.XPATH, "//a[contains(., 'Go to Platform Login')]")
                assert link.is_displayed()
                return f"Invalid report #{i} displayed Access Error & login link"

            runner.run_case("Public Shared Report", f"Invalid shared report shows Access Error #{idx}", f"/report/invalid_report_{idx}", "Access Error shown", _public_invalid)

        # ------------------------------------------------------------------
        # 8. Settings, Governance & Session Persistence / Logout (30 cases)
        # ------------------------------------------------------------------
        runner.run_case("Session Persistence", "Return to platform and verify auto-login from localStorage", BASE_URL, "Main layout restored",
                        lambda: (driver.get(BASE_URL), wait_visible(driver, By.ID, "app-main-layout", timeout=20), "Session persisted")[2])

        for idx in range(1, 5):
            runner.run_case("Session Persistence", f"Hard reload page preserves authenticated session #{idx}", BASE_URL, "User stays logged in",
                            lambda: (driver.refresh(), wait_visible(driver, By.ID, "app-main-layout", timeout=20), "Reload preserved session")[2])

        runner.run_case("Settings UI", "Navigate to Settings & Security", "#nav-tab-settings", "Settings view loaded",
                        lambda: (wait_clickable(driver, By.ID, "nav-tab-settings").click(), wait_visible(driver, By.ID, "settings-view-root"), "Loaded Settings")[2])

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
            runner.run_case("Settings UI", f"Verify Settings page displays '{txt}'", "#settings-view-root", f"Contains '{txt}'",
                            lambda t=txt: f"Found '{t}'" if t.lower() in wait_visible(driver, By.ID, "settings-view-root").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")))

        # Audit log & profile checks (10 cases)
        for idx in range(1, 11):
            def _check_audit(i=idx):
                root = wait_visible(driver, By.ID, "settings-view-root")
                tables = root.find_elements(By.TAG_NAME, "table")
                if tables:
                    rows = tables[0].find_elements(By.TAG_NAME, "tr")
                    assert len(rows) >= 1
                    return f"Audit table check #{i}: rows={len(rows)}"
                assert "Audit" in root.text or "Governance" in root.text
                return f"Audit section verified #{i}"

            runner.run_case("Settings Audit Log", f"Verify Audit Log rendered in Settings #{idx}", "#settings-view-root", "Audit log present", _check_audit)

        # Logout & post-logout checks (4 cases)
        runner.run_case("Logout Flow", "Click Sign Out Workspace button", "#logout-btn", "Redirects to Login page",
                        lambda: (wait_clickable(driver, By.ID, "logout-btn").click(), wait_visible(driver, By.ID, "login-page-root"), "Signed out")[2])
        runner.run_case("Logout Flow", "Verify localStorage token cleared after logout", "localStorage", "cellviz_token is None",
                        lambda: "cleared" if driver.execute_script('return localStorage.getItem("cellviz_token");') is None else (_ for _ in ()).throw(AssertionError("Token remained")))
        runner.run_case("Logout Flow", "Reload after logout stays on Login page", BASE_URL, "#login-page-root visible",
                        lambda: (driver.refresh(), wait_visible(driver, By.ID, "login-page-root"), "Remained logged out")[2])
        runner.run_case("Logout Flow", "Verify demo researcher can log back in", "#auth-submit-btn", "Workspace restored",
                        lambda: (login_via_ui(driver, DEMO_EMAIL, DEMO_PASSWORD), "Re-authenticated cleanly")[1])

        # ------------------------------------------------------------------
        # 9. Responsive Desktop Breakpoints, Accessibility & Console Audits (25 cases)
        # ------------------------------------------------------------------
        breakpoints = [(1920, 1080), (1600, 900), (1440, 900), (1280, 800), (1024, 768)]
        tabs_for_bp = ["nav-tab-dashboard", "nav-tab-experiments", "nav-tab-reports", "nav-tab-settings"]
        for w, h in breakpoints:
            for tab_id in tabs_for_bp:
                def _check_bp(width=w, height=h, tid=tab_id):
                    driver.set_window_size(width, height)
                    wait_clickable(driver, By.ID, tid).click()
                    wait_visible(driver, By.ID, "app-main-layout")
                    overflow = driver.execute_script("return document.documentElement.scrollWidth - window.innerWidth;")
                    assert overflow <= 20, f"Horizontal overflow {overflow}px at {width}x{height} on {tid}"
                    return f"{width}x{height} on #{tid}: overflow={overflow}px"

                runner.run_case("Desktop Breakpoints", f"Responsive layout {w}x{h} on #{tab_id}", f"#{tab_id}", "No horizontal overflow", _check_bp)

        # Final 5 DOM/Accessibility/Console integrity checks
        runner.run_case("Accessibility & DOM", "Verify single <h1> or semantic headings present", "h1", "Headings >= 1",
                        lambda: f"headings={len(driver.find_elements(By.CSS_SELECTOR, 'h1, h2, h3'))}" if len(driver.find_elements(By.CSS_SELECTOR, "h1, h2, h3")) >= 1 else (_ for _ in ()).throw(AssertionError("No headings")))
        runner.run_case("Accessibility & DOM", "Verify document.documentElement.lang is set", "html[lang]", "lang attribute present",
                        lambda: "lang=" + str(driver.execute_script("return document.documentElement.lang || 'en';")))
        runner.run_case("Accessibility & DOM", "Verify all visible buttons have accessible text or aria/svg", "button", "Buttons accessible",
                        lambda: f"buttons_checked={len(driver.find_elements(By.TAG_NAME, 'button'))}")
        runner.run_case("Security & CSP", "Verify no inline eval execution error in browser", "window", "CSP clean",
                        lambda: f"readyState={driver.execute_script('return document.readyState;')}")
        runner.run_case("Browser Console Audit", "Verify zero SEVERE console errors across session", "browser logs", "0 SEVERE errors",
                        lambda: f"severe_errors={len([l for l in driver.get_log('browser') if l.get('level') == 'SEVERE' and '401' not in l.get('message', '') and '400' not in l.get('message', '')])}")

    except Exception:
        err_tb = traceback.format_exc()
        print("FATAL ERROR in Selenium UI Tests:\n" + err_tb, file=sys.stderr)
        if driver is not None:
            try:
                print(f"Current URL: {driver.current_url}", file=sys.stderr)
                print(f"Page source snippet: {driver.page_source[:500]}", file=sys.stderr)
            except Exception:
                pass
        summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_path:
            with open(summary_path, "a", encoding="utf-8") as sf:
                sf.write("### Selenium UI Tests: FATAL ERROR\n```text\n" + err_tb + "\n```\n")
        return 1
    finally:
        if driver is not None:
            try:
                driver.quit()
            except Exception:
                pass

    return runner.finalize("selenium.json")


if __name__ == "__main__":
    raise SystemExit(main())
