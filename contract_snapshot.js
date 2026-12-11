// TỆP SINH TỰ ĐỘNG — không sửa tay. Nguồn: CONTRACT/snapshot.schema.v1.2.json (sha256 9208d43c2bd767ae39b2146ea49948958d6b61ea68460e0cbbb1dda08ec7d8a9)
// và rules.v1.1.json (score.weights, score.levels). Mã kiểm tra trích nguyên văn từ GSATVM_Orchestrator_G3_CANDIDATE.gs.
(function () {
  "use strict";
  function stableG2_(v) {
  if (Array.isArray(v)) return '[' + v.map(stableG2_).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stableG2_(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
  function validateSchemaG3_(data, root) {
  const issues = [];
  const typeOf = x => x === null ? 'null' : Array.isArray(x) ? 'array' : (typeof x === 'number' && Number.isInteger(x)) ? 'integer' : typeof x;
  const eq = (a, b) => stableG2_(a) === stableG2_(b);
  const RFC3339 = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[Tt]([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?([Zz]|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
  const validDate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s; };
  function check(x, s, path, err) {
    if (s === true || s === undefined) return;
    if (s === false) { err.push(path + ': false'); return; }
    if (s.$ref) { check(x, s.$ref.split('/').slice(1).reduce((a, k) => a[k], root), path, err); }
    if (s.allOf) s.allOf.forEach(q => check(x, q, path, err));
    if (s.anyOf && !s.anyOf.some(q => { const e = []; check(x, q, path, e); return !e.length; })) err.push(path + ': anyOf');
    if (s.oneOf && s.oneOf.filter(q => { const e = []; check(x, q, path, e); return !e.length; }).length !== 1) err.push(path + ': oneOf');
    if (s.not) { const e = []; check(x, s.not, path, e); if (!e.length) err.push(path + ': not'); }
    if (s.if) {
      const e = []; check(x, s.if, path, e);
      if (!e.length) { if (s.then) check(x, s.then, path, err); } else if (s.else) check(x, s.else, path, err);
    }
    const t = typeOf(x);
    if (s.type !== undefined) {
      const a = Array.isArray(s.type) ? s.type : [s.type];
      if (!a.some(ty => ty === t || (ty === 'number' && t === 'integer'))) { err.push(path + ': type'); return; }
    }
    if ('const' in s && !eq(x, s.const)) err.push(path + ': const');
    if (s.enum && !s.enum.some(v => eq(v, x))) err.push(path + ': enum');
    if (typeof x === 'string') {
      if (s.pattern && !new RegExp(s.pattern).test(x)) err.push(path + ': pattern');
      const len = Array.from(x).length;
      if (s.minLength !== undefined && len < s.minLength) err.push(path + ': minLength');
      if (s.maxLength !== undefined && len > s.maxLength) err.push(path + ': maxLength');
      if (s.format === 'date-time' && !(RFC3339.test(x) && validDate(x.slice(0, 10)))) err.push(path + ': date-time');
      if (s.format === 'date' && !validDate(x)) err.push(path + ': date');
    }
    if (typeof x === 'number') {
      if (s.minimum !== undefined && x < s.minimum) err.push(path + ': minimum');
      if (s.maximum !== undefined && x > s.maximum) err.push(path + ': maximum');
    }
    if (Array.isArray(x)) {
      if (s.minItems !== undefined && x.length < s.minItems) err.push(path + ': minItems');
      if (s.maxItems !== undefined && x.length > s.maxItems) err.push(path + ': maxItems');
      if (s.uniqueItems && new Set(x.map(stableG2_)).size !== x.length) err.push(path + ': uniqueItems');
      if (s.items) x.forEach((v, i) => check(v, s.items, path + '/' + i, err));
      if (s.contains) {
        const n = x.filter(v => { const e = []; check(v, s.contains, path, e); return !e.length; }).length;
        const min = s.minContains !== undefined ? s.minContains : 1;
        if (n < min) err.push(path + ': contains');
        if (s.maxContains !== undefined && n > s.maxContains) err.push(path + ': maxContains');
      }
    }
    if (x && typeof x === 'object' && !Array.isArray(x)) {
      const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
      (s.required || []).forEach(k => { if (!own(x, k)) err.push(path + '/' + k + ': required'); });
      Object.keys(x).forEach(k => {
        if (s.properties && own(s.properties, k)) check(x[k], s.properties[k], path + '/' + k, err);
        else if (s.additionalProperties === false) err.push(path + '/' + k + ': unknown');
        else if (s.additionalProperties && typeof s.additionalProperties === 'object') check(x[k], s.additionalProperties, path + '/' + k, err);
      });
    }
  }
  check(data, root, '$', issues);
  return issues;
}
  var SNAPSHOT_SCHEMA = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "gsatvm/snapshot.schema.v1.2.json",
  "title": "GSATVM snapshot 1.2 / rules 1.1 — đã phê duyệt, chờ kích hoạt sau nghiệm thu tích hợp",
  "type": "object",
  "required": [
    "schema_version",
    "rules_version",
    "snapshot_id",
    "generated_at",
    "last_success_at",
    "status",
    "stale",
    "approved_count",
    "events",
    "slot",
    "is_demo",
    "source_health_summary",
    "previous_snapshot_at",
    "source_status",
    "withdrawn"
  ],
  "properties": {
    "schema_version": {
      "const": "1.2"
    },
    "rules_version": {
      "const": "1.1"
    },
    "snapshot_id": {
      "type": "string"
    },
    "generated_at": {
      "type": "string",
      "format": "date-time",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+07:00$"
    },
    "last_success_at": {
      "type": [
        "string",
        "null"
      ],
      "format": "date-time"
    },
    "status": {
      "enum": [
        "ok",
        "partial",
        "failed"
      ]
    },
    "stale": {
      "type": "boolean"
    },
    "approved_count": {
      "type": "integer",
      "minimum": 0
    },
    "source_health_summary": {
      "type": "object",
      "required": [
        "total_sources",
        "ok",
        "error",
        "blocked",
        "not_checked"
      ],
      "properties": {
        "total_sources": {
          "type": "integer",
          "minimum": 0
        },
        "ok": {
          "type": "integer",
          "minimum": 0
        },
        "error": {
          "type": "integer",
          "minimum": 0
        },
        "blocked": {
          "type": "integer",
          "minimum": 0
        },
        "not_checked": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "is_demo": {
      "const": false
    },
    "previous_snapshot_at": {
      "anyOf": [
        {
          "type": "string",
          "format": "date-time",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+07:00$"
        },
        {
          "type": "null"
        }
      ]
    },
    "events": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "event_id",
          "version",
          "title",
          "region",
          "event_date",
          "fact",
          "sources",
          "final_score",
          "materiality_band",
          "direction",
          "confidence",
          "approved_at",
          "verification",
          "expert_required",
          "channels",
          "horizon",
          "scores",
          "macro_refs",
          "limitations",
          "source_version",
          "public_summary",
          "source_basis",
          "rules_version"
        ],
        "properties": {
          "event_id": {
            "type": "string"
          },
          "version": {
            "type": "string",
            "pattern": "^v[0-9]+$"
          },
          "title": {
            "type": "string"
          },
          "region": {
            "type": "string"
          },
          "event_date": {
            "type": "string",
            "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"
          },
          "fact": {
            "type": "string"
          },
          "sources": {
            "type": "array",
            "minItems": 1,
            "items": {
              "type": "object",
              "required": [
                "url",
                "name",
                "tier",
                "published_date",
                "source_id",
                "checked_at",
                "locator",
                "evidence"
              ],
              "properties": {
                "source_id": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                },
                "url": {
                  "type": "string",
                  "pattern": "^https?://.+"
                },
                "published_date": {
                  "type": "string",
                  "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"
                },
                "checked_at": {
                  "type": "string",
                  "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([+-][0-9]{2}:[0-9]{2}|Z)$"
                },
                "tier": {
                  "enum": [
                    "primary",
                    "secondary"
                  ]
                },
                "locator": {
                  "type": "string"
                },
                "evidence": {
                  "type": "string"
                },
                "cites": {
                  "type": "string",
                  "minLength": 1
                },
                "origin_group": {
                  "type": "string",
                  "minLength": 1,
                  "description": "Mã nguồn thông tin thực sự; các bài đăng lại cùng nguồn có cùng origin_group."
                }
              },
              "allOf": [
                {
                  "if": {
                    "properties": {
                      "tier": {
                        "const": "secondary"
                      }
                    }
                  },
                  "then": {
                    "required": [
                      "cites",
                      "origin_group"
                    ]
                  }
                }
              ]
            }
          },
          "rules_version": {
            "const": "1.1"
          },
          "final_score": {
            "type": "integer",
            "minimum": 0,
            "maximum": 100
          },
          "materiality_band": {
            "enum": [
              "Không đáng kể",
              "Thấp",
              "Trung bình",
              "Cao",
              "Rất cao"
            ]
          },
          "direction": {
            "enum": [
              "positive",
              "negative",
              "mixed",
              "neutral",
              "unknown"
            ]
          },
          "confidence": {
            "enum": [
              "high",
              "medium",
              "low"
            ]
          },
          "approved_at": {
            "type": "string",
            "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([+-][0-9]{2}:[0-9]{2}|Z)$"
          },
          "public_summary": {
            "type": "string"
          },
          "channels": {
            "type": "array",
            "items": {
              "type": "object",
              "required": [
                "code",
                "direction",
                "mechanism"
              ],
              "properties": {
                "code": {
                  "enum": [
                    "funding",
                    "interest",
                    "fx",
                    "credit_quality",
                    "capital",
                    "profitability",
                    "contagion",
                    "policy"
                  ]
                },
                "direction": {
                  "enum": [
                    "positive",
                    "negative",
                    "mixed",
                    "neutral",
                    "unknown"
                  ]
                },
                "mechanism": {
                  "type": "string"
                },
                "watch": {
                  "type": "string"
                }
              }
            }
          },
          "horizon": {
            "type": "array",
            "items": {
              "enum": [
                "short",
                "medium",
                "long"
              ]
            }
          },
          "scores": {
            "type": "object",
            "required": [
              "R",
              "M",
              "B",
              "P",
              "rationale"
            ],
            "properties": {
              "R": {
                "type": "integer",
                "minimum": 0,
                "maximum": 5
              },
              "M": {
                "type": "integer",
                "minimum": 0,
                "maximum": 5
              },
              "B": {
                "type": "integer",
                "minimum": 0,
                "maximum": 5
              },
              "P": {
                "type": "integer",
                "minimum": 0,
                "maximum": 5
              },
              "rationale": {
                "type": "object",
                "required": [
                  "R",
                  "M",
                  "B",
                  "P"
                ],
                "properties": {
                  "R": {
                    "type": "string",
                    "minLength": 1
                  },
                  "M": {
                    "type": "string",
                    "minLength": 1
                  },
                  "B": {
                    "type": "string",
                    "minLength": 1
                  },
                  "P": {
                    "type": "string",
                    "minLength": 1
                  }
                }
              }
            }
          },
          "verification": {
            "const": "verified"
          },
          "macro_refs": {
            "type": "array",
            "uniqueItems": true,
            "items": {
              "enum": [
                "GDP_YOY_Q",
                "GDP_YOY_CUM",
                "CPI_YOY_M",
                "CPI_MOM_M",
                "CPI_YTD_AVG",
                "CORE_INF_YTD",
                "IIP_YOY_M",
                "TRADE_BAL_M",
                "TRADE_BAL_CUM",
                "FDI_REG_CUM",
                "FDI_DISB_CUM",
                "CREDIT_YTD",
                "CREDIT_YOY",
                "DEPOSIT_YTD",
                "NPL_EX5",
                "NPL_GROSS",
                "LDR_SYS",
                "RE_SHARE",
                "RE_NPL",
                "FX_CENTRAL",
                "IB_ON",
                "IB_1W",
                "IB_1M",
                "OMO_NET_WEEK",
                "OMO_NET_DAY",
                "OMO_RATE",
                "POLICY_REFI",
                "POLICY_REDISC",
                "DEP_RATE_NEW"
              ]
            }
          },
          "limitations": {
            "type": "string"
          },
          "expert_required": {
            "type": "boolean"
          },
          "facts": {
            "type": "array",
            "items": {
              "type": "object",
              "required": [
                "statement",
                "source_id"
              ],
              "properties": {
                "statement": {
                  "type": "string"
                },
                "source_id": {
                  "type": "string"
                }
              }
            }
          },
          "nature": {
            "type": "string"
          },
          "ai_inference": {
            "type": "string"
          },
          "source_version": {
            "type": "object",
            "required": [
              "run_id",
              "revision",
              "candidate_id",
              "sha256"
            ],
            "properties": {
              "run_id": {
                "type": "string"
              },
              "revision": {
                "type": "integer",
                "minimum": 1
              },
              "candidate_id": {
                "type": "string"
              },
              "sha256": {
                "type": "string",
                "pattern": "^[0-9a-f]{64}$"
              }
            }
          },
          "source_basis": {
            "enum": [
              "primary",
              "press_corroborated"
            ]
          },
          "press_check": {
            "type": "object",
            "required": [
              "source_ids",
              "matched_facts",
              "independence_reason",
              "review_note"
            ],
            "properties": {
              "source_ids": {
                "type": "array",
                "minItems": 2,
                "uniqueItems": true,
                "items": {
                  "type": "string",
                  "minLength": 1
                }
              },
              "matched_facts": {
                "type": "array",
                "minItems": 1,
                "items": {
                  "type": "string",
                  "minLength": 1
                }
              },
              "independence_reason": {
                "type": "string",
                "minLength": 1
              },
              "review_note": {
                "type": "string",
                "minLength": 1
              }
            },
            "additionalProperties": false
          }
        },
        "additionalProperties": false,
        "allOf": [
          {
            "if": {
              "properties": {
                "source_basis": {
                  "const": "primary"
                }
              }
            },
            "then": {
              "properties": {
                "sources": {
                  "contains": {
                    "properties": {
                      "tier": {
                        "const": "primary"
                      }
                    }
                  }
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "source_basis": {
                  "const": "press_corroborated"
                }
              }
            },
            "then": {
              "required": [
                "press_check"
              ],
              "properties": {
                "sources": {
                  "contains": {
                    "properties": {
                      "tier": {
                        "const": "secondary"
                      }
                    }
                  },
                  "minContains": 2
                }
              }
            }
          }
        ]
      }
    },
    "withdrawn": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "event_id",
          "version",
          "withdrawn_at",
          "reason"
        ],
        "properties": {
          "event_id": {
            "type": "string"
          },
          "version": {
            "type": "string",
            "pattern": "^v[1-9][0-9]*$"
          },
          "withdrawn_at": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+07:00$"
          },
          "reason": {
            "type": "string",
            "minLength": 1
          }
        },
        "additionalProperties": false
      }
    },
    "slot": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}-(AM|PM)$"
    },
    "source_status": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "source_id",
          "url",
          "status",
          "checked_at"
        ],
        "properties": {
          "source_id": {
            "type": "string"
          },
          "url": {
            "type": "string",
            "pattern": "^https?://.+"
          },
          "status": {
            "enum": [
              "ok",
              "no_new",
              "blocked",
              "error",
              "not_checked"
            ]
          },
          "checked_at": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+07:00$"
          },
          "note": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "group": {
            "type": "string"
          },
          "result": {
            "type": "string"
          }
        }
      }
    }
  },
  "additionalProperties": false
};
  var RULES = {"rules_version":"1.1","weights":{"R":5,"M":7,"B":4,"P":4},"levels":[{"min":0,"max":19,"level":"Không đáng kể"},{"min":20,"max":39,"level":"Thấp"},{"min":40,"max":59,"level":"Trung bình"},{"min":60,"max":79,"level":"Cao"},{"min":80,"max":100,"level":"Rất cao","expert_required":true}]};
  window.GSATVM_CONTRACT = {
    schema_version: "1.2", rules_version: RULES.rules_version, rules: RULES,
    validateSnapshotSchema: function (d) { return validateSchemaG3_(d, SNAPSHOT_SCHEMA); }
  };
})();
