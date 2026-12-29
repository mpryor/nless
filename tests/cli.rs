//! The binary's exit codes and messages for arguments it refuses.

use std::process::{Command, Stdio};

fn run(args: &[&str]) -> (i32, String, String) {
    let home = tempfile::tempdir().unwrap();
    let o = Command::new(env!("CARGO_BIN_EXE_nless"))
        .args(args)
        .env("HOME", home.path())
        .stdin(Stdio::null())
        .output()
        .unwrap();
    let text = |b: &[u8]| String::from_utf8_lossy(b).into_owned();
    (o.status.code().expect("an exit code"), text(&o.stdout), text(&o.stderr))
}

#[test]
fn files_that_cannot_be_read() {
    let dir = tempfile::tempdir().unwrap();
    let missing = dir.path().join("missing.txt");
    for (path, why) in [(missing.as_path(), "No such file or directory"), (dir.path(), "Is a directory")] {
        for mode in [&[][..], &["--no-tui"][..]] {
            let (code, _, err) = run(&[mode, &[path.to_str().unwrap()]].concat());
            assert_eq!(code, 1, "{mode:?} {path:?}: {err}");
            assert!(err.contains(why), "{err}");
        }
    }
}

#[test]
fn arguments_that_do_not_parse() {
    for args in [
        ["-f", "bad-filter-no-equals"],
        ["-x", "bad-filter-no-equals"],
        ["-s", "bad_format"],
        ["-F", "no-arrow-here"],
        ["-o", "xml"],
    ] {
        let (code, out, err) = run(&args);
        assert!(code != 0 && !(out + &err).is_empty(), "{args:?}: {code}");
    }
}

/// Of several tables in one output batch mode writes the first, says where
/// it ends, and writes another when asked for it by number.
#[test]
fn one_table_of_several() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("all.txt");
    let text = "\
NAME                       READY   STATUS    RESTARTS   AGE
pod/web-7d4b9c6f5-abcde    1/1     Running   0          2d
pod/cache-0                1/1     Running   0          5m

NAME                 TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE
service/kubernetes   ClusterIP   10.43.0.1      <none>        443/TCP   30d

NAME                  READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/web   2/2     2            2           2d
";
    std::fs::write(&path, text).unwrap();
    let path = path.to_str().unwrap();

    let (code, out, err) = run(&["--no-tui", path]);
    assert_eq!((code, out.as_str()), (0, "NAME,READY,STATUS,RESTARTS,AGE\r\npod/web-7d4b9c6f5-abcde,1/1,Running,0,2d\r\npod/cache-0,1/1,Running,0,5m\r\n"));
    assert_eq!(err, "nless: the table ends at line 3: the 4 lines under it are another table, left out (--table 2 reads it)\n");

    let (code, out, err) = run(&["--no-tui", "--table", "2", path]);
    assert_eq!((code, out.as_str()), (0, "NAME,TYPE,CLUSTER-IP,EXTERNAL-IP,PORT(S),AGE\r\nservice/kubernetes,ClusterIP,10.43.0.1,<none>,443/TCP,30d\r\n"));
    assert_eq!(err, "nless: the table ends at line 6: the 2 lines under it are another table, left out (--table 3 reads it)\n");

    let (code, out, err) = run(&["--no-tui", "--table", "3", path]);
    assert_eq!((code, out.as_str(), err.as_str()), (0, "NAME,READY,UP-TO-DATE,AVAILABLE,AGE\r\ndeployment.apps/web,2/2,2,2,2d\r\n", ""));

    let (code, out, err) = run(&["--no-tui", "--table", "4", path]);
    assert_eq!((code, out.as_str(), err.as_str()), (1, "", "nless: --table 4: the input has 3 tables\n"));

    let (code, _, _) = run(&["--no-tui", "--table", "0", path]);
    assert_ne!(code, 0);
}

/// Batch mode says how many lines it left out, and where the first was.
#[test]
fn lines_left_out_are_counted() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("a.csv");
    std::fs::write(&path, "a,b,c\n1,2,3\nshort,1\nlong,1,2,3\n\n4,5,6\n").unwrap();
    let (code, out, err) = run(&["--no-tui", "-d", ",", path.to_str().unwrap()]);
    assert_eq!((code, out.as_str()), (0, "a,b,c\r\n1,2,3\r\n4,5,6\r\n"));
    assert_eq!(err, "nless: 2 lines left out: not 3 columns like the header (first: line 3)\n");
}

/// Column patterns with groups are whole regexes in batch mode too, and bad
/// patterns fail instead of matching nothing.
#[test]
fn columns_filter_handles_grouped_patterns() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("c.csv");
    std::fs::write(&path, "method,path,status,size\nGET,/a,200,10\nPOST,/b,500,20\n").unwrap();
    let path = path.to_str().unwrap();

    let (code, out, err) = run(&["--no-tui", "-c", "^(path|status)$", path]);
    assert_eq!((code, out.as_str(), err.as_str()), (0, "path,status\r\n/a,200\r\n/b,500\r\n", ""));

    let (code, out, err) = run(&["--no-tui", "-c", "^(method|path|status|size)$", path]);
    assert_eq!(
        (code, out.as_str(), err.as_str()),
        (0, "method,path,status,size\r\nGET,/a,200,10\r\nPOST,/b,500,20\r\n", "")
    );

    let (code, _, err) = run(&["--no-tui", "-c", "(", path]);
    assert_eq!(code, 1);
    assert!(err.contains("bad column pattern"), "{err}");
}

/// `-c` chooses what it chooses in the app: in the order given, a column's
/// name as it is, and an error when nothing matches.
#[test]
fn columns_are_chosen_as_in_the_app() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("c.csv");
    std::fs::write(&path, "name,count(*),PORT(S)\na,1,80\n").unwrap();
    let path = path.to_str().unwrap();
    for (spec, want) in [
        ("port(s)|name", "PORT(S),name\r\n80,a\r\n"),
        ("count(*)", "count(*)\r\n1\r\n"),
        ("^(port|name)", "name,PORT(S)\r\na,80\r\n"),
    ] {
        assert_eq!(run(&["--no-tui", "-c", spec, path]), (0, want.to_string(), String::new()), "{spec}");
    }
    // sorted and filtered by columns that are not written, or written elsewhere
    let (code, out, _) = run(&["--no-tui", "-c", "port(s)|name", "-s", "name=desc", "-f", "count(*)=1", "-o", "json", path]);
    assert_eq!((code, out.as_str()), (0, "{\"PORT(S)\": \"80\", \"name\": \"a\"}\n"));
    let (code, out, err) = run(&["--no-tui", "-c", "nosuch", path]);
    assert_eq!((code, out.as_str()), (1, ""));
    assert_eq!(err, "nless: no column matches 'nosuch' (columns: name, count(*), PORT(S))\n");
}

/// `--no-tui` does what it is asked, or says that it does not.
#[test]
fn nothing_asked_of_batch_mode_is_left_out() {
    let dir = tempfile::tempdir().unwrap();
    let file = |name: &str, text: &str| {
        let p = dir.path().join(name);
        std::fs::write(&p, text).unwrap();
        p.to_str().unwrap().to_string()
    };
    let a = file("a.csv", "id,name\n1,ann\n2,bob\n");
    let b = file("b.csv", "id,name\n3,cy\n4,di,x\n5,ed\n6,flo\n7,guy\n");
    let log = file("log.txt", "hello there you\nerror one\nfine\nerror two is quite long\n");
    let missing = dir.path().join("missing.csv").to_str().unwrap().to_string();
    let batch = |args: &[&str]| run(&[&["--no-tui"], args].concat());
    let gives = |args: &[&str], out: &str| {
        let r = batch(args);
        assert_eq!((r.0, r.1.replace("\r\n", "\n").as_str()), (0, out), "{args:?}: {}", r.2);
        r.2
    };

    // several files as one table
    let left_out = gives(&["-m", &a, &b], "_source,id,name\na.csv,1,ann\na.csv,2,bob\nb.csv,3,cy\nb.csv,5,ed\nb.csv,6,flo\nb.csv,7,guy\n");
    assert!(left_out.contains("1 line left out: not 2 columns like the header (first: b.csv line 3)"), "{left_out}");
    gives(&["-m", &a, &b, "-f", "_source=b", "-s", "id=desc", "-c", "name", "-o", "tsv"], "_source\tname\nb.csv\tguy\nb.csv\tflo\nb.csv\ted\nb.csv\tcy\n");
    gives(&["-m", &a, &b, "-u", "_source", "-c", "id"], "_source,id\na.csv,1\nb.csv,3\n");
    gives(&["-m", &a, &b, "-o", "raw", "-x", "name=ann"], "id,name\n2,bob\n3,cy\n5,ed\n6,flo\n7,guy\n");
    gives(&["-m", &a, &log, "-f", "any=error"], "_source,log\nlog.txt,error one\nlog.txt,error two is quite long\n");

    // lines without columns
    let lines = "error one\nerror two is quite long\n";
    for args in [&["-f", "any=error"][..], &["-f", "log=error", "--raw"], &["-x", "log=hello|fine"], &["-f", "any=error", "-o", "raw"]] {
        gives(&[&[log.as_str()], args].concat(), lines);
    }
    gives(&[&log, "-s", "log=desc", "-f", "any=error"], "error two is quite long\nerror one\n");
    gives(&[&log, "-f", "any=one", "-o", "json"], "{\"log\": \"error one\"}\n");
    // lines as they were read
    gives(&[&a, "-o", "raw", "-s", "id=desc"], "id,name\n2,bob\n1,ann\n");

    for (args, why) in [
        (&["-m", &a, &missing][..], "missing.csv"),
        (&[&a, &missing], "2 files given"),
        (&[&a, &b], "2 files given"),
        (&[&a, "-w", "5m"], "--time-window is for the TUI"),
        (&[&a, "-S", "x"], "--session is for the TUI"),
        (&[&a, "-w", "garbage"], "'garbage' is not a duration"),
        (&[&a, "-t", "nosuch"], "no theme named 'nosuch'"),
        (&[&a, "-k", "nosuch"], "no keymap named 'nosuch'"),
        (&[&a, "-F", "nosuch -> %H"], "no column named 'nosuch'"),
        (&[&a, "-o", "raw", "-c", "id"], "--columns does nothing with -o raw"),
        (&[&log, "-f", "nosuch=x"], "no column named 'nosuch' (columns: log)"),
        (&[&log, "-c", "nosuch"], "no column matches 'nosuch' (columns: log)"),
    ] {
        let (code, out, err) = batch(args);
        assert_eq!((code, out.as_str()), (1, ""), "{args:?}: {err}");
        assert!(err.contains(why), "{args:?}: {err}");
    }
    assert_eq!(batch(&[&a, "-F", "id -> "]).0, 1);
    // unknown names are refused before the app opens too
    for args in [["-t", "nosuch"], ["-k", "nosuch"], ["-w", "garbage"]] {
        let (code, _, err) = run(&[&["--tui", &a], &args[..]].concat());
        assert!(code == 1 && err.contains(args[1]), "{args:?}: {err}");
    }
    // what only matters in the app does no harm
    gives(&[&a, "-t", "nord", "-k", "emacs", "--tail"], "id,name\n1,ann\n2,bob\n");
}
