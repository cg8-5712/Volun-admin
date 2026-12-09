package admin

import (
	"bytes"
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"volun-data/internal/errhandler"
	"volun-data/internal/model"
)

var historyHeader = [...]string{"项目名称", "数据组负责人", "涉及部门", "活动开始时间", "活动结束时间", "活动地点", "时长通过时间", "状态", "项目描述"}
var errHistoryLayout = errors.New("invalid historical activity ledger layout")

const historyPageSize = 20

func (s *Service) ListHistoricalActivities(c *gin.Context) {
	page, err := strconv.ParseInt(c.DefaultQuery("page", "1"), 10, 32)
	if err != nil || page < 1 || page > 1000000 {
		errhandler.Fail(c, errhandler.InvalidArgument)
		return
	}
	db := s.DB.WithContext(c.Request.Context()).Model(&model.HistoricalActivity{})
	var total int64
	if err := db.Count(&total).Error; err != nil {
		errhandler.Fail(c, errhandler.InternalError)
		return
	}
	var records []model.HistoricalActivity
	if err := db.Order("id ASC").Offset(int(page-1) * historyPageSize).Limit(historyPageSize).Find(&records).Error; err != nil {
		errhandler.Fail(c, errhandler.InternalError)
		return
	}
	rows := make([][len(historyHeader)]string, 0, len(records))
	for _, record := range records {
		rows = append(rows, record.Cells)
	}
	errhandler.OK(c, gin.H{"columns": historyHeader, "rows": rows, "total": total, "page_size": historyPageSize})
}

func (s *Service) ImportHistoricalActivities(c *gin.Context) {
	if c.GetHeader("X-Requested-With") != "XMLHttpRequest" {
		errhandler.Fail(c, errhandler.CSRFValidationFailed)
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 5<<20)
	file, err := io.ReadAll(c.Request.Body)
	if err != nil {
		errhandler.Fail(c, errhandler.InvalidHistoryFile)
		return
	}
	rows, err := readHistoricalActivities(file)
	if err != nil {
		errhandler.Fail(c, errhandler.InvalidHistoryFile)
		return
	}
	content, err := json.Marshal(rows)
	if err != nil {
		errhandler.Fail(c, errhandler.InternalError)
		return
	}
	digest := sha256.Sum256(content)
	batch := hex.EncodeToString(digest[:])
	records := make([]model.HistoricalActivity, len(rows))
	for index, cells := range rows {
		records[index] = model.HistoricalActivity{Batch: batch, Position: index + 1, Cells: cells}
	}
	var imported int64
	err = s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		result := tx.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "batch"}, {Name: "position"}},
			DoNothing: true,
		}).CreateInBatches(&records, 100)
		imported = result.RowsAffected
		return result.Error
	})
	if err != nil {
		errhandler.Fail(c, errhandler.InternalError)
		return
	}
	errhandler.OK(c, gin.H{"imported": imported})
}

func readHistoricalActivities(file []byte) ([][len(historyHeader)]string, error) {
	var readRow func() ([]string, error)
	if bytes.HasPrefix(file, []byte("PK\x03\x04")) {
		workbook, err := excelize.OpenReader(bytes.NewReader(file), excelize.Options{UnzipSizeLimit: 32 << 20})
		if err != nil {
			return nil, err
		}
		defer workbook.Close()
		sheets := workbook.GetSheetList()
		if len(sheets) == 0 {
			return nil, errHistoryLayout
		}
		rows, err := workbook.Rows(sheets[0])
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		readRow = func() ([]string, error) {
			if rows.Next() {
				return rows.Columns()
			}
			if err := rows.Error(); err != nil {
				return nil, err
			}
			return nil, io.EOF
		}
	} else {
		if !utf8.Valid(file) {
			return nil, errHistoryLayout
		}
		reader := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(file, []byte("\ufeff"))))
		reader.FieldsPerRecord = -1
		readRow = reader.Read
	}

	header, err := readRow()
	if err != nil || !slices.Equal(trimEmptyLedgerColumns(header), historyHeader[:]) {
		return nil, errHistoryLayout
	}
	var records [][len(historyHeader)]string
	for {
		values, err := readRow()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		values = trimEmptyLedgerColumns(values)
		if len(values) == 0 {
			continue
		}
		if len(values) > len(historyHeader) || len(records) == 10000 {
			return nil, errHistoryLayout
		}
		var cells [len(historyHeader)]string
		copy(cells[:], values)
		for _, value := range cells {
			if strings.ContainsRune(value, 0) {
				return nil, errHistoryLayout
			}
		}
		records = append(records, cells)
	}
	if len(records) == 0 {
		return nil, errHistoryLayout
	}
	return records, nil
}

func trimEmptyLedgerColumns(values []string) []string {
	for len(values) > 0 && values[len(values)-1] == "" {
		values = values[:len(values)-1]
	}
	return values
}
