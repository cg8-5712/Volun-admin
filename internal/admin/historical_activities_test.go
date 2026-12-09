//go:build integration

package admin_test

import (
	"bytes"
	"encoding/csv"
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"
)

func TestHistoricalActivitiesImport(t *testing.T) {
	const listPath = "/api/v1/admin/historical-activities"
	const importPath = listPath + "/import"
	fixture := setup(t)
	super := fixture.identity(t, "private-history-super", "history-super", "super_admin", false)
	manager := fixture.identity(t, "private-history-manager", "history-manager", "activity_admin", false)
	columns := []string{"项目名称", "数据组负责人", "涉及部门", "活动开始时间", "活动结束时间", "活动地点", "时长通过时间", "状态", "项目描述"}
	accepted := []string{"2026英文歌曲大赛", " 张三 ", "活动部,辅导员", "2026/3/22", "2026/3/24", "J3-210", "2026/5/14", "通过", "歌曲大赛\n组织策划\n"}
	rejected := []string{"2025年学习部期末志愿串讲", "", "学习部", "2025/12/7", "2025/12/25", "无", "", "驳回", "录屏精讲"}
	var text bytes.Buffer
	text.WriteString("\ufeff")
	if err := csv.NewWriter(&text).WriteAll([][]string{columns, accepted, rejected}); err != nil {
		t.Fatal(err)
	}
	if response := fixture.request(http.MethodPost, importPath, text.String(), manager, true); response.Code != http.StatusForbidden {
		t.Fatalf("activity administrator import status = %d", response.Code)
	}
	if response := fixture.request(http.MethodGet, listPath, "", manager, false); response.Code != http.StatusForbidden {
		t.Fatalf("activity administrator list status = %d", response.Code)
	}
	if response := fixture.request(http.MethodPost, importPath, text.String(), super, false); response.Code != http.StatusForbidden {
		t.Fatalf("upload without request header status = %d", response.Code)
	}
	if response := fixture.request(http.MethodPost, importPath, text.String()+"bad,row,with,too,many,columns,,,,extra\n", super, true); response.Code != http.StatusBadRequest {
		t.Fatalf("malformed upload status = %d", response.Code)
	}
	type importResult struct{ Imported int }
	workbook := excelize.NewFile()
	t.Cleanup(func() { _ = workbook.Close() })
	for index, row := range [][]string{columns, accepted, rejected} {
		start, err := excelize.CoordinatesToCellName(1, index+1)
		if err != nil {
			t.Fatal(err)
		}
		if err := workbook.SetSheetRow("Sheet1", start, &row); err != nil {
			t.Fatal(err)
		}
	}
	format := "yyyy/m/d"
	style, err := workbook.NewStyle(&excelize.Style{CustomNumFmt: &format})
	if err != nil {
		t.Fatal(err)
	}
	if err := workbook.SetCellValue("Sheet1", "D2", time.Date(2026, 3, 22, 0, 0, 0, 0, time.UTC)); err != nil {
		t.Fatal(err)
	}
	if err := workbook.SetCellStyle("Sheet1", "D2", "D2", style); err != nil {
		t.Fatal(err)
	}
	xlsx, err := workbook.WriteToBuffer()
	if err != nil {
		t.Fatal(err)
	}
	if result := decode[importResult](t, fixture.request(http.MethodPost, importPath, xlsx.String(), super, true)); result.Imported != 2 {
		t.Fatalf("XLSX imported %d rows, want 2", result.Imported)
	}
	if result := decode[importResult](t, fixture.request(http.MethodPost, importPath, text.String(), super, true)); result.Imported != 0 {
		t.Fatalf("equivalent CSV imported %d duplicate rows, want 0", result.Imported)
	}
	result := decode[struct {
		Columns []string
		Rows    [][]string
		Total   int
	}](t, fixture.request(http.MethodGet, listPath, "", super, false))
	if !slices.Equal(result.Columns, columns) || result.Total != 2 || len(result.Rows) != 2 ||
		!slices.Equal(result.Rows[0], accepted) || !slices.Equal(result.Rows[1], rejected) {
		t.Fatalf("historical activity ledger differs from source: %+v", result)
	}
}
